import LaptopApp from "./laptop/LaptopApp";
import PhoneApp from "./phone/PhoneApp";

export default function App() {
  const isPhoneRoute = window.location.pathname.startsWith("/play");
  return isPhoneRoute ? <PhoneApp /> : <LaptopApp />;
}