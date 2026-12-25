// From beUI (https://beui.dev), MIT licence, see LICENSE in this folder. Sounds and translations taken out.
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
