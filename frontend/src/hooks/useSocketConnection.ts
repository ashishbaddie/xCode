import { useEffect, useState } from "react";
import { connectSocket, disconnectSocket, getSocket } from "../lib/socket";

export type SocketConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "disconnected"
  | "error";

export const useSocketConnection = (enabled: boolean): SocketConnectionState => {
  const [state, setState] = useState<SocketConnectionState>("idle");

  useEffect(() => {
    if (!enabled) {
      setState("idle");
      return;
    }

    const socket = getSocket();
    const handleConnect = (): void => setState("connected");
    const handleDisconnect = (): void => setState("disconnected");
    const handleConnectError = (): void => setState("error");

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);

    setState(socket.connected ? "connected" : "connecting");
    connectSocket();

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      disconnectSocket();
    };
  }, [enabled]);

  return state;
};
