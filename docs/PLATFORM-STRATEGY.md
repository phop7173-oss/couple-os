# Couple OS — Cross-Platform Strategy

## Product Requirement

Couple OS must not be designed around one device combination.

The product must support the same couple experience across supported clients.

Target combinations:

| Client A | Client B |
|---|---|
| Web | Web |
| Web | Android |
| Web | iOS |
| Android | Android |
| Android | iOS |
| iOS | iOS |
| Future desktop | Web |
| Future desktop | Mobile |

---

# Equal Client Model

There is no permanent:

- sender
- receiver
- phone
- laptop
- creator device
- secondary device

role.

Instead:

Client A
Client B

Each client has capabilities.

---

# Capability Model

A client may advertise capabilities such as:

- LOCAL_MEDIA_READ
- LOCAL_MEDIA_WRITE
- MEDIA_TRANSFER_SEND
- MEDIA_TRANSFER_RECEIVE
- WEBRTC_DATA_CHANNEL
- LOCAL_VIDEO_PLAYBACK
- SYNCHRONIZED_PLAYBACK

The domain model must not assume that every platform has every capability.

---

# Media Transfer

Preferred flow:

Client A has movie
+
Client B needs movie
+
both clients support compatible transfer
→ negotiate
→ authenticate
→ transfer
→ verify
→ promote local file
→ mark local readiness

If direct transfer is unavailable:

→ provide a clear supported acquisition path.

Never silently pretend transfer succeeded.

---

# Platform Adapters

Shared application logic:

MediaTransferService

Platform implementations:

WebMediaTransferAdapter
AndroidMediaTransferAdapter
IOSMediaTransferAdapter
FutureDesktopMediaTransferAdapter

The shared service must not directly depend on platform-specific APIs.

---

# Playback

Shared:

PlaybackState

Platform-specific:

WebPlayerAdapter
AndroidPlayerAdapter
IOSPlayerAdapter

The server synchronizes state.

Each client controls its own local player.

---

# Compatibility Matrix

Every major media/session feature must be tested against:

Web ↔ Web
Web ↔ Android
Web ↔ iOS
Android ↔ Android
Android ↔ iOS
iOS ↔ iOS

Unsupported combinations must be explicitly documented.

---

# Important Principle

"Cross-platform" does not mean identical implementation.

It means:

same product behavior
+ same domain rules
+ same security model
+ same shared contracts
+ platform-appropriate implementation
