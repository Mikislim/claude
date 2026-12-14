export type Role = "admin" | "trainer" | "client";
export type Kind = "small" | "personal";

export type Trainer = { id: string; name: string; color: string; active: boolean; profile_id: string | null };

export type Member = {
  id: string;
  profile_id: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  plan: string | null;
  plan_expires_on: string | null;
  goal: string | null;
  limits: string | null;
  coach_id: string | null;
  notify_push: boolean;
  notify_email: boolean;
  archived_at: string | null;
  created_at: string;
};

export type Session = {
  id: string;
  slot_id: string | null;
  date: string;
  start_time: string;
  duration_min: number;
  kind: Kind;
  capacity: number;
  trainer_id: string | null;
  cancelled: boolean;
  note: string | null;
};

export type Exercise = { n: string; sr: string; kg: string };

export type WorkoutCard = {
  id: string;
  session_id: string;
  member_id: string;
  exercises: Exercise[];
  note: string | null;
  trainer_id: string | null;
  updated_at: string;
};

export type Charge = {
  id: string;
  member_id: string;
  description: string;
  amount_cents: number;
  due_on: string;
  paid_at: string | null;
  receipt_number: string | null;
  created_at: string;
};

export type Certificate = {
  id: string;
  member_id: string;
  file_path: string;
  expires_on: string | null;
  status: "pending" | "approved" | "rejected";
  uploaded_at: string;
};

export type Notification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

export const KIND_LABEL: Record<Kind, string> = { small: "Small group", personal: "Personal 1:1" };
