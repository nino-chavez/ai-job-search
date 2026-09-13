import { finish } from "../../src/cli.js"

// Exercises the real CLI entrypoint finalizer without a network request.
await finish(async () => {
  process.stdout.write("x".repeat(128 * 1024 + 123))
  return 0
})
