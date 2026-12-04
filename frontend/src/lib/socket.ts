import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@meetbrief/shared";

export type MeetBriefSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: MeetBriefSocket | null = null;

export const getSocket = (): MeetBriefSocket => {
  if (!socket) {
    socket = io({
      autoConnect: false,
      withCredentials: true,
    });
  }

  return socket;
};

export const connectSocket = (): MeetBriefSocket => {
  const activeSocket = getSocket();
  if (!activeSocket.connected) {
    activeSocket.connect();
  }
  return activeSocket;
};

export const disconnectSocket = (): void => {
  socket?.disconnect();
};

export const resetSocket = (): void => {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
};

export const subscribeToServerEvent = <Event extends keyof ServerToClientEvents>(
  event: Event,
  listener: ServerToClientEvents[Event],
): (() => void) => {
  const activeSocket = getSocket();
  // The public signature is fully typed; the cast bridges socket.io's generic
  // overload for a union of event names.
  activeSocket.on(event, listener as never);
  return () => {
    activeSocket.off(event, listener as never);
  };
};
