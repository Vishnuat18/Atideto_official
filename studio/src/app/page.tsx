import { HeroScreeningRoom } from "@/components/sections/HeroScreeningRoom";
import { ServiceIndexSection } from "@/components/sections/ServiceIndexSection";
import { LivingOpticalSection } from "@/components/sections/LivingOpticalSection";
import { ContactComposer } from "@/components/sections/ContactComposer";

export default function HomePage() {
  return (
    <>
      <HeroScreeningRoom />
      <ServiceIndexSection />
      <LivingOpticalSection />
      <ContactComposer compact={true} />
    </>
  );
}
