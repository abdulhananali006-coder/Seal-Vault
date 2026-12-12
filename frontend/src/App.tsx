import { Routes, Route, Navigate } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import { RequireAuth } from "@/context/AuthContext";
import { RecordsProvider } from "@/context/RecordsContext";
import Home from "@/pages/Home";
import AskAI from "@/pages/AskAI";
import Documents from "@/pages/Documents";
import Verification from "@/pages/Verification";
import Settings from "@/pages/Settings";
import NotFound from "@/pages/NotFound";
import Login from "@/pages/Login";
import Signup from "@/pages/Signup";
import DocumentCompare from "@/pages/DocumentCompare";

export default function App() {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="login" element={<Login />} />
      <Route path="signup" element={<Signup />} />
      <Route path="compare" element={<DocumentCompare />} />

      {/* Protected workspace routes sharing live RecordsProvider */}
      <Route element={<RequireAuth />}>
        <Route
          element={
            <RecordsProvider>
              <AppLayout />
            </RecordsProvider>
          }
        >
          <Route index element={<Navigate to="/overview" replace />} />
          <Route path="overview" element={<Home />} />
          <Route path="copilot" element={<AskAI />} />
          <Route path="vault" element={<Documents />} />
          <Route path="register" element={<Navigate to="/vault?upload=1" replace />} />
          <Route path="audit" element={<Verification />} />
          <Route path="settings" element={<Settings />} />
          <Route path="404" element={<NotFound />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
