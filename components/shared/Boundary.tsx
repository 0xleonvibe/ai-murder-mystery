'use client';

import { Component, type ReactNode } from 'react';

interface BoundaryProps {
  /** Takes the place of what broke. `retry` puts that up once more. */
  fallback: (retry: () => void) => ReactNode;
  children: ReactNode;
}

/** Keeps whatever breaks inside it from taking the rest of the room along. */
export class Boundary extends Component<BoundaryProps, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    return this.state.broken ? this.props.fallback(() => this.setState({ broken: false })) : this.props.children;
  }
}
