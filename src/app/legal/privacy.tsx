import { LegalDocument } from '@/components/legal/legal-document';
import { PRIVACY_DOC } from '@/constants/legal-docs';

export default function PrivacyScreen() {
  return <LegalDocument doc={PRIVACY_DOC} />;
}
