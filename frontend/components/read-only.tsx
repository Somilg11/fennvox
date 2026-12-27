"use client";
import { createContext, useContext } from "react";

/** True for the viewer account of a public demo. The server refuses its changes in any case; this
 * keeps buttons that cannot work off the page. */
export const ReadOnly = createContext(false);
export const useReadOnly = () => useContext(ReadOnly);
