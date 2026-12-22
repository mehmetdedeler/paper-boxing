import { createServer } from "node:http";
import { attachHub } from "../server/hub.js";

const server = createServer((_req, res) => { res.writeHead(426).end("Use a WebSocket."); });
attachHub(server, "/api/ws");
export default server;
