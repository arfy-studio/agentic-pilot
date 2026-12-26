# Journeys · <project>

> What the product asks its users, and the journeys tested from end to end. Read when scoping, testing or reviewing a change to onboarding, a permission, sign-in, payment, a pop-up or a reminder. Updated in the same PR as the change. How to use it: `cadence.md` §7 in the plugin.

## Asked once
<!-- One row per thing asked, whatever the words on screen: "turn on notifications" and "never miss a reminder" are the same row. Cover system permissions, sign-in, consent, plan or trial, code, profile answers, store rating, and one-time messages ("welcome", "trial started"). -->
| What is asked | Every place that can ask it (screen, file) | Where the answer is kept | After a yes | After a no or "later" |
|---|---|---|---|---|
| … | … | … | never again | never again · only from … · after … days |

## Chained journeys
<!-- One install from start to finish, nothing reset or forced on the way. Few and long, not one per screen. -->
| ID | Steps, in order | Variants to cover | Test |
|---|---|---|---|
| J1 | first launch → onboarding → each question answered → account → way in → main screen → quit → reopen | each answer: yes, no, later · each way in: trial, purchase, promo code, restore, skip | … |
