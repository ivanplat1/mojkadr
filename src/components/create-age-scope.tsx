"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

type AgeScope = {
  age: number | undefined;
  setAge: (age: number | undefined) => void;
};

const CreateAgeContext = createContext<AgeScope | null>(null);

export function CreateAgeScope({ children }: { children: ReactNode }) {
  const [age, setAge] = useState<number | undefined>(undefined);
  const value = useMemo(() => ({ age, setAge }), [age]);
  return <CreateAgeContext.Provider value={value}>{children}</CreateAgeContext.Provider>;
}

export function useCreateAge(): AgeScope | null {
  return useContext(CreateAgeContext);
}

export function SceneAgeText({ text }: { text: string }) {
  const scope = useContext(CreateAgeContext);
  if (scope?.age === undefined) return <>{text}</>;
  return <>{text.replaceAll("возраст", String(scope.age))}</>;
}
