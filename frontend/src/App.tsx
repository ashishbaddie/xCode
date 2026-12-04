import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { LiveMeetingPage } from "./pages/LiveMeetingPage";
import { MeetingNotesPage } from "./pages/MeetingNotesPage";
import { MeetingRedirectPage } from "./pages/MeetingRedirectPage";
import { NewMeetingPage } from "./pages/NewMeetingPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PublicSharePage } from "./pages/PublicSharePage";
import { WorkspacePage } from "./pages/WorkspacePage";

const App = () => (
  <BrowserRouter>
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<WorkspacePage />} />
        <Route path="meetings/new" element={<NewMeetingPage />} />
        <Route path="meetings/:meetingId" element={<MeetingRedirectPage />} />
        <Route path="meetings/:meetingId/live" element={<LiveMeetingPage />} />
        <Route path="meetings/:meetingId/notes" element={<MeetingNotesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="share/:token" element={<PublicSharePage />} />
    </Routes>
  </BrowserRouter>
);

export default App;
