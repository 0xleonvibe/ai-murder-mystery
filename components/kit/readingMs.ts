/** How long a few words that go away by themselves have to stay: time to notice them, then to read them. */
export const readingMs = (text: string) => 2400 + 90 * text.length;
