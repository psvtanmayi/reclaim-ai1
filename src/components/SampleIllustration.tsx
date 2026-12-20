import type { MaterialId } from "../types";

export function SampleIllustration({ materialId }: { materialId: MaterialId }) {
  switch (materialId) {
    case "ALUMINUM":
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <rect x="24" y="16" width="32" height="50" rx="6" fill="#94A3B8" stroke="#E2E8F0" strokeWidth="2" />
          <ellipse cx="40" cy="18" rx="14" ry="4" fill="#CBD5E1" />
          <rect x="24" y="30" width="32" height="18" fill="#16A34A" />
          <path d="M35 39l4 4 7-8" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "PAPER_CUP":
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <path d="M22 22h36l-5 46H27L22 22z" fill="#D6C7B2" stroke="#F5EFE6" strokeWidth="2" />
          <rect x="19" y="15" width="42" height="7" rx="3" fill="#FFFFFF" />
          <rect x="24" y="34" width="32" height="16" fill="#78350F" />
          <path d="M40 27c2 3 4 5 4 7a4 4 0 1 1-8 0c0-2 2-4 4-7z" fill="#2563EB" />
        </svg>
      );
    case "TEXTILE":
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <path
            d="M26 16l-14 14 8 8 6-5v33h28V33l6 5 8-8-14-14-8 6h-12l-8-6z"
            fill="#4ADE80"
            stroke="#DCFCE7"
            strokeWidth="2"
          />
          <circle cx="46" cy="48" r="5" fill="#78350F" fillOpacity="0.8" />
        </svg>
      );
    case "EWASTE":
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <rect x="24" y="10" width="32" height="60" rx="6" fill="#334155" stroke="#F59E0B" strokeWidth="2.5" />
          <rect x="28" y="18" width="24" height="42" rx="2" fill="#1E293B" />
          <path d="M34 24l12 14-8 6 10 12" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="40" cy="65" r="2.5" fill="#94A3B8" />
        </svg>
      );
    case "HDPE":
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <rect x="30" y="10" width="16" height="8" rx="2" fill="#0E7490" />
          <path d="M24 22h28l6 10v34a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5V32l4-10z" fill="#67E8F9" stroke="#ECFEFF" strokeWidth="2" />
          <rect x="46" y="30" width="7" height="16" rx="3" fill="#0F172A" />
        </svg>
      );
    case "COMPOSITE":
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <path d="M22 16l4 4h28l4-4v48l-4-4H26l-4 4V16z" fill="#14B8A6" stroke="#CCFBF1" strokeWidth="2" />
          <circle cx="40" cy="40" r="10" fill="#F59E0B" />
        </svg>
      );
    case "GLASS":
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <rect x="27" y="12" width="26" height="8" rx="2" fill="#94A3B8" />
          <rect x="22" y="20" width="36" height="48" rx="8" fill="#86EFAC" fillOpacity="0.78" stroke="#DCFCE7" strokeWidth="2" />
          <rect x="26" y="34" width="28" height="18" rx="2" fill="#FFFFFF" fillOpacity="0.82" />
        </svg>
      );
    case "PET":
    default:
      return (
        <svg viewBox="0 0 80 80" className="w-24 h-24" aria-hidden="true">
          <rect x="31" y="8" width="18" height="8" rx="2" fill="#DC2626" />
          <path
            d="M33 16h14l4 10v40a6 6 0 0 1-6 6H35a6 6 0 0 1-6-6V26l4-10z"
            fill="#60A5FA"
            fillOpacity="0.9"
            stroke="#DBEAFE"
            strokeWidth="2"
          />
          <rect x="29" y="34" width="22" height="14" fill="#FFFFFF" fillOpacity="0.82" />
          <circle cx="38" cy="57" r="5" fill="#78350F" fillOpacity="0.88" />
        </svg>
      );
  }
}
