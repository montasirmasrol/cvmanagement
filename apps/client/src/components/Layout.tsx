import { FormEvent, useEffect, useState } from "react";
import { Container, Nav, Navbar, Button, Form, Badge } from "react-bootstrap";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import i18n from "../i18n/i18n";
import { useAuth } from "../auth/AuthContext";
import { api } from "../api/client";

export function Layout() {
  const { t } = useTranslation();
  const { user, logout, hasRole, refresh } = useAuth();
  const [q, setQ] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  async function setTheme(theme: "light" | "dark") {
    document.documentElement.setAttribute("data-bs-theme", theme);
    localStorage.setItem("theme", theme);
    if (user) {
      await api.patch("/profile/me/preferences", { preferredTheme: theme });
      await refresh();
    }
  }

  function setLanguage(lang: "en" | "bn") {
    localStorage.setItem("language", lang);
    i18n.changeLanguage(lang);
    if (user) api.patch("/profile/me/preferences", { preferredLanguage: lang }).catch(() => undefined);
  }

  return (
    <>
      <Navbar expand="lg" className={`app-navbar ${scrolled ? "scrolled" : ""}`}>
        <Container fluid="xl">
          <Navbar.Brand as={Link} to="/" className="brand-mark">
            <span className="brand-dot" />
            {t("appName")}
          </Navbar.Brand>
          <Navbar.Toggle aria-controls="main-nav" />
          <Navbar.Collapse id="main-nav">
            <Nav className="me-auto">
              <Nav.Link as={Link} to="/">{t("home")}</Nav.Link>
              <Nav.Link as={Link} to="/positions">{t("positions")}</Nav.Link>
              {user && <Nav.Link as={Link} to="/profile">{t("profile")}</Nav.Link>}
              {user && <Nav.Link as={Link} to="/my-cvs">{t("myCVs")}</Nav.Link>}
              {hasRole("RECRUITER") && <Nav.Link as={Link} to="/attributes">{t("attributes")}</Nav.Link>}
              {hasRole("ADMIN") && <Nav.Link as={Link} to="/admin/users">{t("admin")}</Nav.Link>}
            </Nav>
            <Form className="d-flex me-2 my-2 my-lg-0" onSubmit={onSearch} style={{ minWidth: 220 }}>
              <Form.Control size="sm" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
            </Form>
            <div className="d-flex align-items-center gap-1 flex-wrap">
              <Button size="sm" variant="outline-secondary" onClick={() => setTheme("light")}>{t("light")}</Button>
              <Button size="sm" variant="outline-secondary" onClick={() => setTheme("dark")}>{t("dark")}</Button>
              <Button size="sm" variant="outline-secondary" onClick={() => setLanguage("en")}>EN</Button>
              <Button size="sm" variant="outline-secondary" onClick={() => setLanguage("bn")}>BN</Button>
              {user ? (
                <>
                  <Badge bg="teal" className="ms-1" style={{ background: "#0f766e" }}>{user.displayName || user.email}</Badge>
                  <Button size="sm" variant="outline-danger" onClick={logout}>{t("logout")}</Button>
                </>
              ) : (
                <>
                  <Button as={Link as any} to="/login" size="sm" variant="outline-primary">{t("login")}</Button>
                  <Button as={Link as any} to="/register" size="sm" variant="primary" style={{ background: "#0f766e", borderColor: "#0f766e" }}>{t("register")}</Button>
                </>
              )}
            </div>
          </Navbar.Collapse>
        </Container>
      </Navbar>
      <Container fluid="xl" className="app-main">
        <Outlet />
      </Container>
    </>
  );
}
