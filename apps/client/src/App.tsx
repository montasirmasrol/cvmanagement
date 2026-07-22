import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RequireAuth } from "./components/RequireAuth";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { PositionsPage } from "./pages/PositionsPage";
import { PositionDetailPage } from "./pages/PositionDetailPage";
import { PositionEditPage } from "./pages/PositionEditPage";
import { AttributesPage } from "./pages/AttributesPage";
import { ProfilePage } from "./pages/ProfilePage";
import { MyCVsPage } from "./pages/MyCVsPage";
import { CVPage } from "./pages/CVPage";
import { PositionCVsPage } from "./pages/PositionCVsPage";
import { SearchPage } from "./pages/SearchPage";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { PublicProfilePage } from "./pages/PublicProfilePage";
import { NotFoundPage } from "./pages/NotFoundPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/positions" element={<PositionsPage />} />
          <Route path="/positions/new" element={<RequireAuth roles={["RECRUITER"]}><PositionEditPage /></RequireAuth>} />
          <Route path="/positions/:id/edit" element={<RequireAuth roles={["RECRUITER"]}><PositionEditPage /></RequireAuth>} />
          <Route path="/positions/:id" element={<PositionDetailPage />} />
          <Route path="/positions/:id/cvs" element={<RequireAuth roles={["RECRUITER"]}><PositionCVsPage /></RequireAuth>} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
          <Route path="/users/:id" element={<RequireAuth><PublicProfilePage /></RequireAuth>} />
          <Route path="/my-cvs" element={<RequireAuth><MyCVsPage /></RequireAuth>} />
          <Route path="/cvs/:id" element={<RequireAuth><CVPage /></RequireAuth>} />
          <Route path="/attributes" element={<RequireAuth roles={["RECRUITER"]}><AttributesPage /></RequireAuth>} />
          <Route path="/admin/users" element={<RequireAuth roles={["ADMIN"]}><AdminUsersPage /></RequireAuth>} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
