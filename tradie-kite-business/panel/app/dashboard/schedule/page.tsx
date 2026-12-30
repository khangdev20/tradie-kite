import { z } from "zod";
import { ScheduleBoard } from "./ScheduleBoard";

export const metadata = { title: "Schedule" };

export default async function SchedulePage({ searchParams }: {
  searchParams: Promise<{ day?: string | string[] }>;
}) {
  const day = z.string().date().safeParse((await searchParams).day);
  const initialDay = day.success ? day.data : undefined;
  return <ScheduleBoard key={initialDay} initialDay={initialDay} />;
}
