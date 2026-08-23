# Couple OS — Product Principles

## 1. Couple First

Every major decision must improve the experience of two partners sharing their relationship.

## 2. Private by Default

Couple data belongs to the couple.

Never expose shared relationship information unnecessarily.

## 3. Experience Over Features

Do not maximize feature count.

Prefer a smaller number of coherent, high-quality experiences.

## 4. Movie Date Is a Feature, Not the Product

Movie Date is the first major differentiator.

It must live naturally inside the broader Couple OS.

## 5. No Random AI Features

AI must never be added merely because AI is available.

AI features require a clear relationship use case.

## 6. No Fake Functionality

Never create UI that pretends a production capability exists when the backend does not support it.

## 7. Real Data Over Mock Data

Development fixtures may exist for testing, but production-facing functionality must use real application state.

## 8. Shared State Must Be Authoritative

For shared couple features, the backend/database/realtime architecture must determine authoritative state.

Clients must not silently invent conflicting state.

## 9. Realtime Where It Matters

Realtime synchronization should be used where both partners need to observe shared state immediately.

Do not add realtime complexity where it provides no meaningful value.

## 10. Mobile First

Couple OS is fundamentally a mobile application.

Desktop/web development must not compromise the mobile experience.

## 11. Design Consistency

Features must use the established Couple OS design system rather than inventing their own visual language.

## 12. Progressive Complexity

Build the smallest correct implementation first.

Add complexity only when product requirements justify it.

## 13. Security Before Convenience

Never weaken authentication, authorization, privacy, or data isolation to make development easier.

## 14. Preserve Existing Functionality

A new task must not unnecessarily break previously accepted functionality.

## 15. One Product Direction

Every task must connect to the master product specification and roadmap.

AI agents must not independently redefine Couple OS.

## 16. Human Acceptance

Automated verification proves engineering correctness.

The Product Owner manually verifies the actual application before the next feature is accepted.

## 17. Production Quality

"Works on my machine" is not the definition of done.

Production readiness requires:

* correctness
* security
* maintainability
* reliability
* usability
* testing
* documentation

## 18. Avoid Premature Business Complexity

Do not implement prematurely:

* advertising
* subscriptions
* payments
* monetization systems

unless a later approved product phase explicitly requires them.

