import { useEffect, useState } from "react";
import { ENV } from "@/lib/env";

export const useBaseUrl = () => {
  const [baseUrl, setBaseUrl] = useState(ENV.appUrl || "https://genmeta.app");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setBaseUrl(`${window.location.protocol}//${window.location.host}`);
    }
  }, []);

  return baseUrl;
};
