import { FaGithub, FaLinkedin } from "react-icons/fa";

const Footer = () => (
  <footer className="border-t border-line bg-base-100">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 text-sm text-muted md:px-6">
      <img src="/DevLogo.png" alt="DevConnect" className="size-7 rounded-full" />
      <p className="mr-auto">© {new Date().getFullYear()} DevConnect</p>
      <a href="mailto:maheshgite2811@gmail.com" className="hover:text-accent">maheshgite2811@gmail.com</a>
      <a aria-label="GitHub" href="https://github.com/Mahesh-Gite-28" target="_blank" rel="noreferrer" className="btn btn-circle btn-ghost"><FaGithub size={18} /></a>
      <a aria-label="LinkedIn" href="https://www.linkedin.com/in/mahesh-gite" target="_blank" rel="noreferrer" className="btn btn-circle btn-ghost"><FaLinkedin size={18} /></a>
    </div>
  </footer>
);
export default Footer;
