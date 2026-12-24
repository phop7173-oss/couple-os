#!/usr/bin/env node
/**
 * Re-bundle the 3D house prototype into the mobile app (Integration M1).
 *
 * Source of truth stays prototype/house/ (index.html + assets/three.min.js).
 * This script produces a single offline HTML document (Three.js inlined as
 * a data URI, app bridge injected) split into string parts under
 * apps/mobile/assets/house/, so Metro bundles it with no network and no
 * extra native asset dependency. Re-run after every prototype update:
 *
 *   node scripts/bundle-house.mjs
 *
 * Background-music MP3s are not in the repo yet; their relative refs are
 * left in place and fail gracefully (no music, no crash) until the files
 * ship — see docs/design/INTEGRATION_PLAN.md. The app feature flag
 * `backgroundMusic` stays off until then.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const houseDir = join(root, "prototype", "house");
const outDir = join(root, "apps", "mobile", "assets", "house");

const BUNDLE_VERSION = process.env.HOUSE_BUNDLE_VERSION ?? "2026-12-24-m2";
const PART_SIZE = 600_000;

/**
 * Bridge injected into the house page in the app build only.
 * - Hides prototype-only controls (identity switch, simulate partner):
 *   in the app, hero identity and partner presence are real or honestly
 *   unknown — never simulated.
 * - Receives app -> house messages via window.__coupleOSBridge.receive().
 * - Sends house -> app messages via ReactNativeWebView.postMessage,
 *   validated app-side against @couple-os/contracts house-bridge schemas.
 * Extension point: future house features call
 * window.__coupleOSBridge.sendActionIntent("namespace.action", {...}).
 */
const bridgeScript = `
<script>
(function () {
  "use strict";
  var VERSION = ${JSON.stringify(BUNDLE_VERSION)};
  function post(type, payload) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(
        JSON.stringify({ v: 1, type: type, payload: payload })
      );
    }
  }
  function hidePrototypeControls() {
    ["identityRow", "simModeRow", "simLabel"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.style.display = "none";
    });
    document.querySelectorAll(".simnote").forEach(function (el) {
      el.style.display = "none";
    });
  }
  var chip = document.createElement("div");
  chip.id = "appPartnerPresence";
  chip.style.cssText =
    "position:fixed;top:10px;right:10px;z-index:9999;padding:6px 10px;" +
    "border-radius:999px;background:rgba(13,11,20,.72);color:#F4F1FA;" +
    "font:12px system-ui,sans-serif;pointer-events:none";
  chip.textContent = "Partner · unknown";
  function setPresence(state) {
    chip.textContent =
      state === "online"
        ? "Partner · online"
        : state === "offline"
          ? "Partner · offline"
          : "Partner · unknown";
  }

  /* --- Milestone 2: realtime partner sync hooks ---
     Partner character is driven ONLY by real partner events from the
     app. Offline/last-known state is labelled stale in the chip and
     never simulated forward. Hero state is reported ~4Hz on change;
     partner-directed actions are reported as actionIntents and the
     server enforces receiver-mode gating. */
  var heroCharacterId = "astrea";
  function chars() {
    var api = window.__coupleOS;
    if (!api) return null;
    var hero = heroCharacterId === "hito" ? api.hito : api.astrea;
    return { api: api, hero: hero, partner: hero.partner };
  }
  function applyPartnerState(p) {
    var c = chars();
    if (!c || !p) return;
    if (p.mode && c.partner.mode !== p.mode) {
      c.api.setMode(c.partner, p.mode, true);
    }
    if (p.position) {
      c.partner.root.position.x = p.position.x;
      c.partner.root.position.z = p.position.z;
      if (typeof p.position.yaw === "number") {
        c.partner.root.rotation.y = p.position.yaw;
      }
    }
    if (p.stale) chip.textContent = "Partner · offline (last known)";
  }
  function applyPartnerAction(p) {
    var c = chars();
    if (!c || !p || !p.action) return;
    var kind = p.action.replace(/^partner\./, "");
    if (["hug", "kiss", "comfort", "gift", "follow"].indexOf(kind) >= 0) {
      c.api.doAction(kind, c.partner);
    } else if (p.action.indexOf("reaction.") === 0) {
      if (c.api.showToast) {
        c.api.showToast("partnerReaction",
          "<b>" + c.partner.name + "</b> reacted ♥", [], 2.5);
      }
    } else if (p.action.indexOf("invite.") === 0) {
      if (c.api.showToast) {
        c.api.showToast("partnerInvite",
          "<b>" + c.partner.name + "</b>: " + p.action.slice(7), [], 4);
      }
    }
  }
  var lastHeroKey = "";
  function reportHeroState() {
    var c = chars();
    if (!c) return;
    var h = c.hero;
    var payload = {
      mode: h.mode || "happy",
      roomId: c.api.personRoom ? c.api.personRoom(h) : "living",
      position: {
        x: Math.round(h.root.position.x * 100) / 100,
        z: Math.round(h.root.position.z * 100) / 100,
        yaw: Math.round(h.root.rotation.y * 100) / 100,
      },
      action: h.sleeping ? "sleep" : h.activity || "idle",
      characterId: heroCharacterId,
    };
    var key = JSON.stringify(payload);
    if (key === lastHeroKey) return;
    lastHeroKey = key;
    post("heroState", payload);
  }
  function wrapHeroActions() {
    var api = window.__coupleOS;
    if (!api || api.__m2Wrapped) return;
    api.__m2Wrapped = true;
    var origDo = api.doAction;
    api.doAction = function (kind, actorWanted) {
      var c = chars();
      if (c && (!actorWanted || actorWanted === c.hero)) {
        post("actionIntent", { action: "partner." + kind });
      }
      return origDo.apply(this, arguments);
    };
    var origMode = api.setMode;
    api.setMode = function (ch, mode, quiet) {
      var result = origMode.apply(this, arguments);
      reportHeroState();
      return result;
    };
  }
  window.__coupleOSBridge = {
    receive: function (json) {
      var msg;
      try { msg = JSON.parse(json); } catch (e) { return; }
      if (!msg || msg.v !== 1) return;
      if (msg.type === "heroIdentity") {
        var character =
          msg.payload && msg.payload.characterId
            ? msg.payload.characterId
            : "astrea";
        heroCharacterId = character;
        if (window.__coupleOS && window.__coupleOS.setIdentity) {
          window.__coupleOS.setIdentity(character, true);
        }
        wrapHeroActions();
        reportHeroState();
        hidePrototypeControls();
      } else if (msg.type === "partnerPresence") {
        setPresence(msg.payload && msg.payload.state);
      } else if (msg.type === "partnerState") {
        applyPartnerState(msg.payload);
      } else if (msg.type === "partnerAction") {
        applyPartnerAction(msg.payload);
      }
    },
    sendActionIntent: function (action, payload) {
      post("actionIntent", Object.assign({ action: action }, payload || {}));
    },
  };
  function boot() {
    document.body.appendChild(chip);
    hidePrototypeControls();
    wrapHeroActions();
    setInterval(reportHeroState, 250);
    post("ready", { bundleVersion: VERSION });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
</script>`;

let html = readFileSync(join(houseDir, "index.html"), "utf8");
const three = readFileSync(join(houseDir, "assets", "three.min.js"));
const threeDataUri =
  "data:application/javascript;base64," + three.toString("base64");
if (!html.includes('src="assets/three.min.js"')) {
  throw new Error("prototype index.html: three.js script tag not found");
}
html = html.replace('src="assets/three.min.js"', `src="${threeDataUri}"`);
if (!html.includes("</body>")) {
  throw new Error("prototype index.html: </body> not found");
}
html = html.replace("</body>", `${bridgeScript}\n</body>`);

mkdirSync(outDir, { recursive: true });
const parts = [];
for (let i = 0; i < html.length; i += PART_SIZE) {
  parts.push(html.slice(i, i + PART_SIZE));
}
parts.forEach((part, i) => {
  writeFileSync(
    join(outDir, `houseBundle.part${i + 1}.ts`),
    `// Generated by scripts/bundle-house.mjs — do not edit by hand.\n` +
      `export const part${i + 1} = ${JSON.stringify(part)};\n`,
  );
});
writeFileSync(
  join(outDir, "houseBundle.ts"),
  `// Generated by scripts/bundle-house.mjs — do not edit by hand.\n` +
    `// Offline single-file house document (Three.js inlined, app bridge\n` +
    `// injected). Re-run the script after prototype updates.\n` +
    parts.map((_, i) => `import { part${i + 1} } from "./houseBundle.part${i + 1}";`).join("\n") +
    `\n\nexport const HOUSE_BUNDLE_VERSION = ${JSON.stringify(BUNDLE_VERSION)};\n` +
    `export const houseHtml: string = ${parts.map((_, i) => `part${i + 1}`).join(" + ")};\n`,
);
console.log(
  `house bundle ${BUNDLE_VERSION}: ${html.length} chars in ${parts.length} parts -> apps/mobile/assets/house/`,
);
