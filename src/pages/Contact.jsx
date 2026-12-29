import { ArrowLeft, Mail, Phone } from "lucide-react";
import { Link } from "react-router-dom";
import StrieveGridBadge from "../components/StrieveGridBadge";

const contacts = [
  { name: "Suhas S Girjesh", phone: "+917483419489", displayPhone: "+91 74834 19489" },
  { name: "Prajwal K R", phone: "+919590861058", displayPhone: "+91 95908 61058" },
];

export default function Contact() {
  return (
    <main className="min-h-[calc(100vh-120px)] bg-black px-5 py-12 text-white sm:py-20">
      <section className="mx-auto max-w-3xl">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to CinePass
        </Link>

        <div className="mt-10 border-b border-white/10 pb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#ff233d]">We’re here to help</p>
          <h1 className="mt-3 text-4xl font-black sm:text-5xl">Contact us</h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-zinc-400 sm:text-base">
            Questions about a screening or your booking? Reach the CinePass team by email or phone.
          </p>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          <a
            href="mailto:sgfilms0707@gmail.com"
            className="group flex min-h-36 flex-col justify-between border border-white/10 bg-zinc-950 p-5 transition hover:border-[#ff233d]/60"
          >
            <Mail className="h-5 w-5 text-[#ff233d]" />
            <span>
              <span className="block text-xs uppercase tracking-[0.16em] text-zinc-500">Email</span>
              <span className="mt-1 block break-all text-sm font-semibold text-white group-hover:text-[#ff5368]">sgfilms0707@gmail.com</span>
            </span>
          </a>

          {contacts.map((contact) => (
            <a
              key={contact.phone}
              href={`tel:${contact.phone}`}
              className="group flex min-h-36 flex-col justify-between border border-white/10 bg-zinc-950 p-5 transition hover:border-[#ff233d]/60"
            >
              <Phone className="h-5 w-5 text-[#ff233d]" />
              <span>
                <span className="block text-xs uppercase tracking-[0.16em] text-zinc-500">{contact.name}</span>
                <span className="mt-1 block text-sm font-semibold text-white group-hover:text-[#ff5368]">{contact.displayPhone}</span>
              </span>
            </a>
          ))}
        </div>

        <div className="mt-7 flex flex-col items-start justify-between gap-4 border border-white/10 bg-zinc-950 p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-zinc-500">Ownership</p>
            <p className="mt-1 text-sm font-semibold text-white">CinePass is a Strieve Grid product</p>
          </div>
          <StrieveGridBadge />
        </div>
      </section>
    </main>
  );
}
