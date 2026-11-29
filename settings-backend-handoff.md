# Backend handoff: Settings page

Written Nov 29, 2026, against `main` at `a15daef` (PR 64 merged).

## Where things stood at `a15daef`

The frontend items below have since changed; see "Frontend status" at the end.

- The Settings page (`/settings`) is live.
- Onboarding answers are saved only in the browser (`localStorage` key `groceryBuddyAnswers`). Nothing reaches the database, and accounts on the same browser share them.
- The units (cm/in, lb/kg) and the "Something else" / "Other" text are not saved at all.
- **Delete Account** only closes its popup.
- The AI features do not receive diet, allergies or dislikes.

## 1. Database: `UserProfile` (accounts app)

One-to-one with the Django user, `on_delete=CASCADE`. Every field may be blank, so a new user has an empty profile.

| Field | Type | Allowed values |
|---|---|---|
| `preferred_name` | string, 50 | free text (frontend answer `name`) |
| `goals` | JSON list | Eat more balanced meals, Spend less on groceries, Save time planning, Waste less food, Get inspired in the kitchen |
| `household` | string | Just me, 2 people, 3–4 people, 5 or more people |
| `diet` | string | A bit of everything, Vegetarian, Vegan, Pescatarian, Flexitarian, Something else |
| `diet_detail` | string, 200 | free text |
| `allergies` | JSON list | None, Peanuts, Tree nuts, Dairy, Eggs, Wheat / gluten, Soy, Fish / shellfish, Other |
| `allergy_detail` | string, 200 | free text |
| `dislikes` | string, 500 | free text |
| `budget` | string | Under $50, $50–$100, $100–$150, $150–$200, $200+, I’m figuring that out |
| `cooking` | string | Under 15 minutes, 15–30 minutes, 30–45 minutes, I enjoy taking my time |
| `updated_at` | auto timestamp | |

Copy option strings exactly from `src/pages/Onboarding.jsx`; some use en dashes (–) and a curly apostrophe (’). `None` cannot be combined with other allergies.

**Team decision:** onboarding also asks `age` (1–120), `sex`, `height` (36–96 in, 90–245 cm) and `weight` (60–700 lb, 27–320 kg). This data is sensitive and I found no feature that uses it. Recommendation: do not store it. If we do, add the unit fields too.

## 2. Profile endpoint

```
GET   /api/accounts/profile/   -> 200 profile object (create an empty one if missing)
PATCH /api/accounts/profile/   -> 200 updated profile object
```

Example body:

```json
{
  "preferred_name": "Sam",
  "goals": ["Waste less food"],
  "diet": "Vegetarian",
  "diet_detail": "",
  "allergies": ["Peanuts", "Other"],
  "allergy_detail": "sesame",
  "dislikes": "mushrooms"
}
```

- DRF view, `SupabaseAuthentication`, `IsAuthenticated`, `never_cache`.
- Always use `request.user`. Never accept a user id from the request.
- Invalid values return 400. The frontend client shows `detail`, or the field errors.
- The frontend sends a bearer token and no cookies.

## 3. Use the profile in the AI features (safety)

Affects `recipes/generate/`, `recipes/chat/` and `shopping/generate/`.

- Load the profile on the server and add diet, allergies, allergy detail and dislikes to each prompt.
- State that allergens must never be suggested, including as optional ingredients.
- Treat the free-text fields as untrusted data, as the chat prompt already does for its JSON fields.
- A prompt rule is not a guarantee. Consider also rejecting results whose ingredients or item names match a listed allergen.

## 4. Delete account

```
DELETE /api/accounts/account/   -> 204
```

(`/api/accounts/me/` is a GET-only view for the older session sign-in, so use a new path.)

1. Authenticate with the bearer token.
2. Delete the Supabase auth user through the admin API, using the Supabase subject stored in `SupabaseIdentity`.
3. Only if that succeeds, delete the Django user. This cascades to groceries, identities and the profile.
4. If step 2 fails, return an error and delete nothing.

The order matters: if only the Django user is deleted, a still-valid Supabase login recreates it. Also check what happens with an unexpired token right after deletion.

- Needs `SUPABASE_SERVICE_ROLE_KEY` in the backend environment on Render, and a blank entry in `backend/.env.example`.
- Never put this key in the frontend, in logs or in git.

## 5. Tests and rollout

- [ ] Profile: requires sign-in, users only see their own, invalid values rejected
- [ ] AI prompts include allergies and diet
- [ ] Delete: success cascades; Supabase failure deletes nothing (mock the admin call)
- [ ] Merge PR 59 first. Its description says its migration already ran on Supabase.
- [ ] Run the new migration on the live database
- [ ] Add the service role key on Render and redeploy

## Frontend status

Added with this note. See `src/profile-store.js` for the exact requests.

- Settings and onboarding use `GET` and `PATCH /api/accounts/profile/`. While that returns 404, 405 or 501, answers are saved in the browser, per account.
- `age`, `sex`, `height` and `weight` are never sent; they stay in the browser.
- Delete Account calls `DELETE /api/accounts/account/`, then signs out. While the endpoint is missing, it says the account was not deleted.
- When the server profile is empty, the form starts from answers saved in the browser. They reach the server on the next save.
