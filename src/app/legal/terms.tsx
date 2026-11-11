import { LegalDocument } from '@/components/legal/legal-document';
import { TERMS_DOC } from '@/constants/legal-docs';

export default function TermsScreen() {
  return <LegalDocument doc={TERMS_DOC} />;
}
