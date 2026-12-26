// Server-Sent Events: how they are written, and a reply that consists of them.

export function sseHeaders(): HeadersInit {
  return {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // nginx would hold everything back until the stream ends
  };
}

export function encodeSSE(payload: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

/** A comment, which every reader skips. */
const FILLER = new TextEncoder().encode(': .\n\n');

/**
 * An SSE reply written by `produce`, which runs to its end even when the reader is gone, and must not reject. WebKit may
 * hold back the end of a fetch stream until more bytes arrive (bug 322545), so a filler comment follows every event and is
 * repeated each second while the next one is being prepared.
 */
export function streamReply<T>(produce: (send: (event: T) => void) => Promise<void>): Response {
  let reader: ReadableStreamDefaultController<Uint8Array> | null = null;
  const write = (chunk: Uint8Array): void => reader?.enqueue(chunk);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      reader = controller;
      write(FILLER);
      const filler = setInterval(() => write(FILLER), 1000);
      void produce(event => {
        write(encodeSSE(event));
        write(FILLER);
      }).finally(() => {
        clearInterval(filler);
        reader?.close();
      });
    },
    cancel() {
      reader = null;
    },
  });
  return new Response(body, { headers: sseHeaders() });
}
