import { RoomProblemPage } from '@/components/shared/RoomProblem';

/** An address that leads nowhere. */
export default function NotFound() {
  return <RoomProblemPage kind="lost" />;
}
