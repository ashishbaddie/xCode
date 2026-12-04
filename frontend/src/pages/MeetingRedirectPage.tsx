import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { meetingDestination } from "../lib/meeting";
import { useMeetingStore } from "../stores/meetingStore";

export const MeetingRedirectPage = () => {
  const { meetingId } = useParams<{ meetingId: string }>();
  const navigate = useNavigate();
  const loadMeeting = useMeetingStore((state) => state.loadMeeting);

  useEffect(() => {
    let cancelled = false;

    if (!meetingId) {
      navigate("/", { replace: true });
      return;
    }

    const existing = useMeetingStore.getState().activeMeeting;
    if (existing?.id === meetingId) {
      navigate(meetingDestination(existing), { replace: true });
      return;
    }

    void loadMeeting(meetingId).then((meeting) => {
      if (!cancelled) {
        navigate(meeting ? meetingDestination(meeting) : "/", { replace: true });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [meetingId, loadMeeting, navigate]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <LoaderCircle className="h-6 w-6 animate-spin text-brand-500" />
      <p className="mt-3 text-sm text-slate-500">Opening meeting…</p>
    </div>
  );
};
