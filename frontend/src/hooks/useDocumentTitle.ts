import { useEffect } from "react";

export const useDocumentTitle = (title: string | null | undefined): void => {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title ? `${title} · MeetBrief` : "MeetBrief";

    return () => {
      document.title = previousTitle;
    };
  }, [title]);
};
