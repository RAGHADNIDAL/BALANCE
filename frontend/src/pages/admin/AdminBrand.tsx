import logo from "../../assets/logo.png";

// The BALANCE logo (the same image as the mobile app).
// It is drawn as a mask, so CSS can give it any color (text color).
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`adm-logo-mark ${className}`}
      style={{ WebkitMaskImage: `url(${logo})`, maskImage: `url(${logo})` }}
      role="img"
      aria-label="BALANCE logo"
    />
  );
}

// Logo + name + "Admin" tag (sidebar and login page)
function AdminBrand() {
  return (
    <div className="adm-brand">
      <LogoMark />
      <span className="adm-brand-name">BALANCE</span>
    </div>
  );
}

export default AdminBrand;