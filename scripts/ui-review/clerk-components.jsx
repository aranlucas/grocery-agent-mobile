import { useReview } from "@/review-fixtures";
export const ClerkProvider = ({ children }) => <>{children}</>;
export const ClerkLoaded = ({ children }) => <>{children}</>;
export const ClerkLoading = () => null;
export function Show({ when, children }) {
  const state = useReview();
  return (when === "signed-in") === state.signedIn ? <>{children}</> : null;
}
