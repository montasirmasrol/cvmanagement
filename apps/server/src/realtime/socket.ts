import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { env } from "../config/env.js";

let io: Server | null = null;

export function initSocket(httpServer: HttpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.clientUrl, credentials: true },
  });

  io.on("connection", (socket) => {
    socket.on("join-position", (positionId: string) => {
      if (positionId) socket.join(`position:${positionId}`);
    });
    socket.on("leave-position", (positionId: string) => {
      if (positionId) socket.leave(`position:${positionId}`);
    });
  });

  return io;
}

export function getIO() {
  return io;
}

export function emitDiscussionPost(positionId: string, post: unknown) {
  io?.to(`position:${positionId}`).emit("discussion:new", post);
}
