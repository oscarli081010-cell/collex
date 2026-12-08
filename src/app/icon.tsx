import { brandIcon } from "@/lib/brandIcon";

export const size = { width: 96, height: 96 };
export const contentType = "image/png";

export default function Icon() {
  return brandIcon(96, true);
}
