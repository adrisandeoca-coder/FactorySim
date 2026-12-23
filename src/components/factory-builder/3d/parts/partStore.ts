import { create } from 'zustand';

/** What the library panel and the 3D view tell each other. Nothing here is saved. */
interface PartUi {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Library id being dragged from the panel, with the pointer that holds it */
  drag: { part: string; x: number; y: number } | null;
  setDrag: (drag: PartUi['drag']) => void;
  /** A click in the panel: put it in the middle of the view */
  place: { part: string; n: number } | null;
  placeInView: (part: string) => void;
  selected: string | null;
  select: (id: string | null) => void;
}

export const usePartUi = create<PartUi>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
  drag: null,
  setDrag: (drag) => set({ drag }),
  place: null,
  placeInView: (part) => set((s) => ({ place: { part, n: (s.place?.n ?? 0) + 1 } })),
  selected: null,
  select: (selected) => set({ selected }),
}));
