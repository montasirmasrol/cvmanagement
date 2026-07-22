import { FormEvent, useEffect, useState } from "react";
import { Alert, Button, Form, Nav, Tab } from "react-bootstrap";
import { Link, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { io } from "socket.io-client";
import { api, getErrorMessage } from "../api/client";
import { socketUrl } from "../api/urls";
import { useAuth } from "../auth/AuthContext";
import { PageHeader } from "../components/PageHeader";
import { useTranslation } from "react-i18next";

export function PositionDetailPage() {
  const { id } = useParams();
  const { user, hasRole } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [position, setPosition] = useState<any>(null);
  const [posts, setPosts] = useState<any[]>([]);
  const [content, setContent] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const [p, d] = await Promise.all([api.get(`/positions/${id}`), api.get(`/positions/${id}/discussions`)]);
    setPosition(p.data);
    setPosts(d.data);
  }

  useEffect(() => {
    load().catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const socket = io(socketUrl(), { transports: ["websocket", "polling"] });
    socket.emit("join-position", id);
    socket.on("discussion:new", (post) => {
      setPosts((prev) => (prev.some((p) => p.id === post.id) ? prev : [...prev, post]));
    });
    const poll = setInterval(() => {
      api.get(`/positions/${id}/discussions`).then((r) => setPosts(r.data)).catch(() => undefined);
    }, 4000);
    return () => {
      socket.emit("leave-position", id);
      socket.disconnect();
      clearInterval(poll);
    };
  }, [id]);

  async function createCv() {
    try {
      const res = await api.post(`/cvs/from-position/${id}`);
      navigate(`/cvs/${res.data.id}`);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function postDiscussion(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api.post(`/positions/${id}/discussions`, { content });
      setPosts((prev) => [...prev, res.data]);
      setContent("");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  async function exportExcel() {
    try {
      const res = await api.get(`/positions/${id}/cvs/export`, { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `position-cvs.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  if (!position) return <div className="text-muted">Loading…</div>;

  return (
    <>
      <PageHeader
        title={position.title}
        subtitle={`${position.company || "Company"} · ${position.level || "Level"} · ${position.accessType}`}
        actions={
          <>
            {hasRole("RECRUITER") && (
              <>
                <Button variant="outline-primary" onClick={() => navigate(`/positions/${id}/edit`)}>{t("edit")}</Button>
                <Button variant="outline-secondary" onClick={() => navigate(`/positions/${id}/cvs`)}>CVs</Button>
                <Button variant="outline-success" onClick={exportExcel}>{t("export")}</Button>
              </>
            )}
            {user && position.accessible !== false && (
              <Button style={{ background: "#0f766e", borderColor: "#0f766e" }} onClick={createCv}>Generate CV</Button>
            )}
          </>
        }
      />
      {error && <Alert variant="danger">{error}</Alert>}

      <div className="surface-card mb-3">
        <p className="mb-2">{position.shortDescription}</p>
        <div className="small text-muted">CVs submitted: {position._count?.cvs ?? 0} · Max projects: {position.maxProjects}</div>
        <div className="mt-2 tag-cloud">
          {(position.projectTags || []).map((pt: any) => (
            <span key={pt.tagId}>{pt.tag.name}</span>
          ))}
        </div>
      </div>

      <Tab.Container defaultActiveKey="template">
        <Nav variant="tabs" className="mb-3">
          <Nav.Item><Nav.Link eventKey="template">Template</Nav.Link></Nav.Item>
          <Nav.Item><Nav.Link eventKey="access">Access rules</Nav.Link></Nav.Item>
          <Nav.Item><Nav.Link eventKey="discussion">{t("discussion")}</Nav.Link></Nav.Item>
        </Nav>
        <Tab.Content>
          <Tab.Pane eventKey="template">
            <div className="surface-card">
              <table className="table data-table mb-0">
                <thead><tr><th>Attribute</th><th>Type</th><th>Required</th></tr></thead>
                <tbody>
                  {(position.attributes || []).map((a: any) => (
                    <tr key={a.id}><td>{a.attribute.name}</td><td>{a.attribute.type}</td><td>{a.required ? "Yes" : "No"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Tab.Pane>
          <Tab.Pane eventKey="access">
            <div className="surface-card">
              {position.accessType === "PUBLIC" ? (
                <div className="text-muted">Public — all authenticated candidates may apply.</div>
              ) : (
                <ul className="mb-0">
                  {(position.accessRules || []).map((r: any) => (
                    <li key={r.id}>{r.attribute.name} {r.operator} {r.valueString ?? r.valueNumber ?? ""}</li>
                  ))}
                </ul>
              )}
            </div>
          </Tab.Pane>
          <Tab.Pane eventKey="discussion">
            <div className="surface-card">
              <div className="discussion-feed mb-3">
                {posts.map((p) => (
                  <div key={p.id} className="discussion-item">
                    <div className="d-flex justify-content-between small text-muted mb-1">
                      <span>
                        {hasRole("RECRUITER") ? (
                          <Link to={`/users/${p.author.id}`}>{p.author.displayName || p.author.email}</Link>
                        ) : (
                          p.author.displayName || p.author.email
                        )}
                      </span>
                      <span>{new Date(p.createdAt).toLocaleString()}</span>
                    </div>
                    <ReactMarkdown>{p.content}</ReactMarkdown>
                  </div>
                ))}
                {!posts.length && <div className="text-muted">{t("empty")}</div>}
              </div>
              {user ? (
                <Form onSubmit={postDiscussion}>
                  <Form.Control as="textarea" rows={3} placeholder="Markdown supported…" value={content} onChange={(e) => setContent(e.target.value)} />
                  <Button className="mt-2" type="submit" size="sm" style={{ background: "#0f766e", borderColor: "#0f766e" }}>Post</Button>
                </Form>
              ) : (
                <Alert variant="secondary" className="mb-0">Sign in to join the discussion. <Link to="/login">Sign in</Link></Alert>
              )}
            </div>
          </Tab.Pane>
        </Tab.Content>
      </Tab.Container>
    </>
  );
}
