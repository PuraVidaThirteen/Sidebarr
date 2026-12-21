# Sidebarr on Google Play: listing and form answers

Everything to paste into Play Console for the first release. It matches the
App Store listing (`store/asc.mjs`) and the privacy policy
(`src/constants/legal-docs.ts`), except as noted. Android has no Apple sign-in
and no contact search.

- **Package name:** `com.puravidasoftware.sidebarr`. It can never change after the first upload.
- **Developer account:** organization, Pura Vida Software, LLC, D-U-N-S 119374842.

## Create app

| Field | Answer |
|---|---|
| App name | Sidebarr |
| Default language | English (United States) – en-US |
| App or game | App |
| Free or paid | Free |

## Main store listing

**App name** (30 characters max)

```
Sidebarr
```

**Short description** (80 characters max)

```
Meet people whose goals match yours, find events, and ask someone who knows.
```

**Full description** (4,000 characters max)

```
Sidebarr is where the people, events, and conversations that grow your career live in one place.

Meet people whose goals line up with yours, not just their job title. Each profile can carry a short record of experience and the subjects someone actually knows. When a gathering is worth showing up for, it is here. When you need someone who has already solved the problem, you can ask.

People
• Recommendations based on what you are looking for, your interests, and your expertise
• Up to four chapters of experience, and the subjects you know
• A clear look at why you match, including shared interests and mutual connections
• Connect in person by scanning each other's code
• Bring in the connections you already have from a LinkedIn export

Events
• In-person events near you that match your focus
• Add a Luma or Eventbrite event and say you're going
• Start a Sidebarr, a private gathering, in your own words

Experts
• State a specific problem
• People who know that subject can answer

Sign in with Google, GitHub, LinkedIn, or email.

Sidebarr is made by Pura Vida Software.
```

**Graphics.** Ready in this folder. To remake them, run `python3 store/google-play/compose-play.py`.

| Play Console field | File | Size |
|---|---|---|
| App icon | `icon-512.png` | 512 × 512 |
| Feature graphic | `feature-graphic.png` | 1024 × 500 |
| Phone screenshots | `phone/1-welcome.png` … `phone/6-relations.png`, in that order | 1080 × 1920 |

The screenshots are real Android screens with demo people. `raw/` holds the
untouched captures.

**Store settings**

| Field | Answer |
|---|---|
| Category | Social |
| Tags | Networking, Events, Professional |
| Email | support@puravidasoftware.tech |
| Website | https://www.puravidasoftware.tech/sidebarr |
| Phone | Leave blank. Optional, and it would be shown publicly. |

## App content (Policy → App content)

**Privacy policy**
https://www.puravidasoftware.tech/gathering-privacy-policy

**App access:** All or some functionality is restricted. Add instructions:

- Name: Review account
- Username: `applesupport@puravidasoftware.tech`
- Password: in `.support-login.local` in the project folder. Never commit it.
- Other information: "On the welcome screen tap Log in, then Log in with email. Enter the email address and the password, then tap Log in. No code is needed for this account."

The account must still exist when Google reviews. `node scripts/support-login.mjs remove`
deletes it, so don't run that while a review is pending.

**Ads:** No, the app does not contain ads.

**Content rating (IARC questionnaire)**

| Question | Answer |
|---|---|
| Category | Social or communication |
| Violence, sexual content, language, controlled substances, gambling | No to all |
| Can users interact or exchange content with each other? | Yes |
| Does the app share the user's current physical location with other users? | No. Location is a city typed on the profile, not GPS. |
| Does the app allow users to purchase digital goods? | No |
| Is this a web browser or search engine? | No |

**Target audience:** 18 and over only. Not designed for children. Don't include
the app in the Families program.

**News app:** No.

**Government app:** No.

**Financial features:** None.

**Health:** None.

### Data safety

**Overview**

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | Yes |
| Is all of the user data collected by your app encrypted in transit? | Yes |
| Which ways do you provide for users to request that their data is deleted? | In the app, and by web link. Web link: https://www.puravidasoftware.tech/sidebarr-support |

Supabase (hosting), OpenAI (matching) and Clearbit/Photon (lookups as you type)
act for Sidebarr as service providers. Google's rules don't count that as
sharing, so every type below is collected but **not shared**. Nothing is sold,
and nothing is used for ads or analytics.

| Data type | Collected | Optional? | Why |
|---|---|---|---|
| Personal info → Name | Yes | Required | App functionality, Account management |
| Personal info → Email address | Yes | Required | App functionality, Account management |
| Personal info → User IDs | Yes | Required | App functionality, Account management |
| Personal info → Phone number | Yes | Optional | App functionality (members can find you by your full number) |
| Personal info → Other info (headline, company, interests, experience) | Yes | Required | App functionality |
| Location → Approximate location (the city you type) | Yes | Required | App functionality |
| Messages → Other in-app messages | Yes | Optional | App functionality |
| Photos and videos → Photos (profile photo) | Yes | Optional | App functionality |
| Contacts (connections imported from a LinkedIn file) | Yes | Optional | App functionality |
| App activity → Other user-generated content (posts, events, problems, answers) | Yes | Optional | App functionality |

For each type: **processed ephemerally**: No. **Shared**: No.

Not collected: precise location, the phone's address book, financial info,
health, audio, files, calendar, web history, app interactions, crash logs,
device or other IDs.

## Delete account URL (Google asks for it separately)

https://www.puravidasoftware.tech/sidebarr-support

The page has a "Delete your account" section with the in-app steps and an
email link. Google wants the page to name the developer, and right now only
the linked Sidebarr page does. Adding "Pura Vida Software, LLC" to the support
page would make that clear.

## First release

1. Upload the first build (.aab) by hand in Play Console under
   **Test and release → Testing → Internal testing**. Google doesn't accept the
   first upload any other way.
2. Accept **Play App Signing** when asked.
3. Add yourself and anyone else as internal testers, and install from the link.
4. When it looks right, promote it to **Production** and send it for review.
   Review usually takes up to 7 days for a new app.
