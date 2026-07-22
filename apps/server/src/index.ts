import { createServer } from "http";
import app from "./app.js";
import { env } from "./config/env.js";
import { initSocket } from "./realtime/socket.js";

const httpServer = createServer(app);
initSocket(httpServer);

httpServer.listen(env.serverPort, () => {
  console.log(`API running on http://localhost:${env.serverPort}`);
});
