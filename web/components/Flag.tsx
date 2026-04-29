import "flag-icons/css/flag-icons.min.css";

const ISO3_TO_ISO2: Record<string, string> = {
  JPN: "JP", ISL: "IS", NOR: "NO", CHN: "CN", RUS: "RU", KOR: "KR",
  FRA: "FR", GBR: "GB", USA: "US", DEU: "DE", ESP: "ES", ITA: "IT",
  ARG: "AR", PRT: "PT", IND: "IN", AUS: "AU", NZL: "NZ", CAN: "CA",
  BRA: "BR", ZAF: "ZA", CHL: "CL", PER: "PE", ECU: "EC", SEN: "SN",
  MRT: "MR", GIN: "GN", IRL: "IE", DNK: "DK", FIN: "FI", SWE: "SE",
  NLD: "NL", BEL: "BE", POL: "PL", PAN: "PA", LBR: "LR", MLT: "MT",
  CYP: "CY", GRC: "GR", TUR: "TR", VNM: "VN", THA: "TH", IDN: "ID",
  PHL: "PH", MYS: "MY", SGP: "SG", TWN: "TW", HKG: "HK",
};

function normalize(code: string): string | null {
  const up = code.trim().toUpperCase();
  if (up.length === 2) return up.toLowerCase();
  if (up.length === 3) {
    const m = ISO3_TO_ISO2[up];
    return m ? m.toLowerCase() : null;
  }
  return null;
}

type Size = "sm" | "md" | "lg";

const SIZE_CLASS: Record<Size, string> = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-2xl",
};

type Props = {
  code?: string | null;
  size?: Size;
  className?: string;
};

export function Flag({ code, size = "md", className = "" }: Props) {
  if (!code) {
    return <span aria-hidden className={`${SIZE_CLASS[size]} ${className}`}>🏳️</span>;
  }
  if (code === "CPWF") {
    return <span aria-hidden className={`${SIZE_CLASS[size]} ${className}`}>🦐</span>;
  }
  const iso2 = normalize(code);
  if (!iso2) {
    return <span aria-hidden className={`${SIZE_CLASS[size]} ${className}`}>🏳️</span>;
  }
  return (
    <span
      className={`fi fi-${iso2} ${SIZE_CLASS[size]} ${className} inline-block align-middle`}
      role="img"
      aria-label={code.toUpperCase()}
      style={{ width: "1.4em", height: "1em", borderRadius: "2px" }}
    />
  );
}
