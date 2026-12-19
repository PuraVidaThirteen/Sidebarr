import { LEGAL_CONTACT_EMAIL, PRIVACY_UPDATED, TERMS_UPDATED } from './legal';

export type LegalSection = { heading: string; body: string[] };

export type LegalDocument = {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
};

export const TERMS_DOC: LegalDocument = {
  title: 'Sidebarr Terms of Service',
  updated: TERMS_UPDATED,
  intro:
    'These Terms of Service ("Terms") govern your use of Sidebarr, the professional networking app from PuraVidaSoftware, LLC ("we," "our," or "us"), a Florida limited liability company. By creating an account or using Sidebarr, you agree to these Terms. If you do not agree, do not use the app.',
  sections: [
    {
      heading: '1. Eligibility',
      body: [
        'Sidebarr is for professional networking. You must be at least 18 years old and able to form a binding contract. By using the app you represent that you meet this requirement and that the information you provide is accurate.',
      ],
    },
    {
      heading: '2. The service',
      body: [
        'Sidebarr helps you meet people, attend and host events, and build professional relationships. Features include a profile, Discover matching, conversations, connections, and gatherings. We may add, change, or remove features at any time.',
      ],
    },
    {
      heading: '3. Your account',
      body: [
        'You may sign in with email (a one-time code), Apple, Google, GitHub, or LinkedIn. You are responsible for activity on your account. Keep your sign-in method secure. You may not impersonate anyone, create a fake professional identity, or share an account.',
      ],
    },
    {
      heading: '4. Your content',
      body: [
        'You keep ownership of the profile details, photos, posts, messages, and event information you submit. You grant us a worldwide, non-exclusive license to host, display, and share that content as needed to operate Sidebarr (for example, showing your profile to other members when you are discoverable).',
        'Do not post content that is illegal, harassing, discriminatory, misleading, or that infringes someone else\'s rights. We may remove content or suspend accounts that violate these Terms.',
      ],
    },
    {
      heading: '5. Connecting with others',
      body: [
        'Matching suggestions are informational, not a guarantee of fit. You decide who to contact. Treat other members professionally. Unsolicited spam, scraping other members\' data, or using Sidebarr to harass anyone is prohibited.',
      ],
    },
    {
      heading: '6. Events and gatherings',
      body: [
        'Hosts are responsible for their events, including venue, safety, and any fees they charge. Sidebarr is a discovery and coordination tool. We are not the organizer of third-party events and are not liable for what happens at them.',
      ],
    },
    {
      heading: '7. Acceptable use',
      body: [
        'You agree not to: violate law; reverse-engineer or disrupt the service; scrape or harvest member data; upload malware; attempt to access another account; or use Sidebarr for anything other than legitimate professional networking.',
      ],
    },
    {
      heading: '8. Third-party services',
      body: [
        'Sign-in and some features rely on third parties (for example Apple, Google, GitHub, LinkedIn, and our hosting provider). Their terms and privacy policies apply to their services. We are not responsible for those services.',
      ],
    },
    {
      heading: '9. Disclaimer and limitation of liability',
      body: [
        'Sidebarr is provided "as is." We do not warrant uninterrupted or error-free operation. To the maximum extent permitted by law, PuraVidaSoftware, LLC is not liable for indirect, incidental, or consequential damages, or for introductions, events, or conversations that occur through the app.',
      ],
    },
    {
      heading: '10. Termination',
      body: [
        'You may stop using Sidebarr and ask us to close your account at any time. We may suspend or terminate access if you violate these Terms or if we discontinue the service.',
      ],
    },
    {
      heading: '11. Changes',
      body: [
        'We may update these Terms. The "Last updated" date will change when we do. Continued use after an update means you accept the revised Terms.',
      ],
    },
    {
      heading: '12. Governing law',
      body: [
        'These Terms are governed by the laws of the State of Florida, USA, without regard to conflict-of-law rules.',
      ],
    },
    {
      heading: '13. Contact',
      body: [`Questions about these Terms: PuraVidaSoftware, LLC — ${LEGAL_CONTACT_EMAIL}`],
    },
  ],
};

export const PRIVACY_DOC: LegalDocument = {
  title: 'Sidebarr Privacy Policy',
  updated: PRIVACY_UPDATED,
  intro:
    'This Privacy Policy explains how PuraVidaSoftware, LLC ("we," "our," or "us") collects, uses, and shares information in Sidebarr, our professional networking app. It applies to Sidebarr only, not to our other apps.',
  sections: [
    {
      heading: '1. Information you provide',
      body: [
        'When you create an account we collect the details you enter or that your sign-in provider shares, which may include name, email address, profile photo, headline, company, location, interests, and what you are networking for. You can also add a phone number, which is optional.',
        'You may also provide messages, connection requests, event details, imported contacts (for example from a file you choose to upload), and calendar or event-source links you connect.',
      ],
    },
    {
      heading: '2. Sign-in providers',
      body: [
        'You can sign in with email (we send a one-time code), Apple, Google, GitHub, or LinkedIn. Those companies authenticate you and may share a name, email, and photo with us. We do not receive your provider password. Their privacy policies govern their handling of your account with them.',
      ],
    },
    {
      heading: '3. Information from your device',
      body: [
        'The app asks for access to your camera if you scan another member\'s code or take a profile photo, and to your photo library if you choose a photo from it. If you choose to find friends to invite, the app asks for access to your contacts. They are read on your phone to show and search the list. We do not upload or store them, and an invitation is sent only when you send it yourself from your own messaging or email app. Location in Sidebarr is the city or place you type on your profile so we can show nearby events; we do not require background GPS tracking to use the app.',
      ],
    },
    {
      heading: '4. How we use information',
      body: [
        'We use this information to operate Sidebarr: to create your account and profile, suggest people and events, send connection and message notifications you opt into, improve matching, keep the service secure, and communicate about the app.',
        'Sidebarr uses OpenAI to suggest people and to help you set up gatherings. To do this, we send OpenAI limited profile information about you and the members being considered: name, headline, interests, location, and, where relevant, an internal member ID, your company, what members are open to, and number of mutual connections. If you describe a gathering, we also send what you typed. We do not send OpenAI your email address, password, photo, or private messages.',
      ],
    },
    {
      heading: '5. How we share information',
      body: [
        'Your profile is visible to other members when Discoverable is on (it is on by default; you can turn it off in Privacy settings). Existing connections can still see your profile if you go private.',
        'While Discoverable is on, members can also find you by searching your name, or by entering your full sign-in email address or your full phone number if you added one. We do not show your phone number to other members. If you send someone your personal invite code, they can see your profile and connect with you until the code expires, even if you are private.',
        'We use infrastructure providers to host the app (currently Supabase for authentication, database, and file storage). They process data only to provide those services. We also use OpenAI for the features described above, and Clearbit and Photon to look up company names and places as you type them. We do not sell your personal information.',
      ],
    },
    {
      heading: '6. Retention and deletion',
      body: [
        `We keep account data while your account is active. Delete your account in the app from Profile or Privacy. That removes your profile, messages, and sign-in. You can also email ${LEGAL_CONTACT_EMAIL} from the address on your account. We may retain limited records as required by law or to resolve disputes.`,
      ],
    },
    {
      heading: '7. Children',
      body: [
        'Sidebarr is not directed to children. You must be 18 or older. We do not knowingly collect personal information from anyone under 18. If you believe a minor has created an account, contact us and we will delete it.',
      ],
    },
    {
      heading: '8. Security',
      body: [
        'We use industry-standard safeguards such as encrypted connections and access controls. No method of transmission or storage is completely secure.',
      ],
    },
    {
      heading: '9. Your choices',
      body: [
        'You can edit your profile, turn Discoverable off, adjust notification preferences, and sign out in the app. You can also disconnect a social login by contacting us or through the provider.',
      ],
    },
    {
      heading: '10. Changes',
      body: [
        'We may update this policy. We will change the "Last updated" date when we do. Material changes may also be noted in the app.',
      ],
    },
    {
      heading: '11. Contact',
      body: [
        `PuraVidaSoftware, LLC, Florida, USA. ${LEGAL_CONTACT_EMAIL}`,
      ],
    },
  ],
};
