import { Link } from "react-router-dom";
import { Button } from "react-bootstrap";

export function NotFoundPage() {
  return (
    <div className="surface-card text-center py-5">
      <h1 className="display-font">Page not found</h1>
      <p className="text-muted">The page you requested does not exist.</p>
      <Button as={Link as any} to="/" style={{ background: "#0f766e", borderColor: "#0f766e" }}>
        Back home
      </Button>
    </div>
  );
}
