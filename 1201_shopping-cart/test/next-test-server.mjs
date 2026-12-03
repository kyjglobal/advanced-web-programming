import { once } from "node:events"
import { createServer } from "node:http"
import next from "next"

process.once("disconnect", () => process.exit(0))

const hostname = "127.0.0.1"
const app = next({ dev: false, hostname, quiet: true })
await app.prepare()

const server = createServer(app.getRequestHandler())
server.listen(0, hostname)
await once(server, "listening")
process.send({ port: server.address().port })
