# Couple OS — Asset Strategy

## 1. Principle

Assets are part of the product system.

They must not be randomly generated or selected independently by different development tasks.

## 2. Asset Categories

```text
assets/
├── branding/
├── icons/
├── illustrations/
├── characters/
├── avatars/
├── backgrounds/
├── animations/
└── sounds/
```

The exact repository location may be adjusted to match the final mobile architecture.

## 3. Branding

Centralize:

* Couple OS logo
* wordmark
* app icon
* splash assets
* brand marks

## 4. Icons

Prefer a consistent icon library/system for ordinary interface actions.

The mobile app currently uses Ionicons via `@expo/vector-icons` for shell and
navigation icons (COUPLE-012). This is a single consistent icon family; the
complete product icon system is finalized during the dedicated design-polish
phase.

Custom icons should be created only where the product requires a distinctive visual identity.

Do not use random icons from different visual families.

## 5. Illustrations

Illustrations should have a consistent:

* style
* proportions
* color language
* emotional tone

Use them selectively.

## 6. Characters

If Couple OS later uses couple/character representations, define:

* visual style
* proportions
* expressions
* poses
* customization rules
* animation rules

Character assets must be reusable across the product.

## 7. Images and Media

User-generated media must remain separate from application-owned assets.

Application assets:

```text
controlled by product
```

User media:

```text
controlled by user
```

Do not mix the two storage models.

## 8. Asset Naming

Use predictable names.

Example:

```text
logo-primary
icon-cinema
icon-calendar
illustration-empty-memories
character-default
```

Avoid names such as:

```text
final2
new-new
cute-final
test-image
```

## 9. Licensing

Every external asset must have an appropriate license for the intended production use.

Do not introduce copyrighted assets without permission.

## 10. Asset Pipeline

Future asset workflow:

```text
Design decision
 ↓
Asset creation/selection
 ↓
License verification
 ↓
Optimization
 ↓
Repository/storage
 ↓
Reusable component
 ↓
Feature
```

## 11. UI Asset Rule

A task may use existing approved assets.

A task must not introduce a new visual language without updating the design system.

## 12. Visual Polish Phase

The complete asset library should be established during the dedicated design-polish phase rather than delaying functional development now.

