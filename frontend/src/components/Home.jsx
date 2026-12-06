import { Users, BriefcaseBusiness, Sprout, Network } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import AIChatbot from "./AIChatbot";

const tags = [
  "Frontend Developer",
  "Backend Engineer",
  "Full-Stack Dev",
  "Open Source Lover",
  "ReactJS",
  "Node.js",
  "MongoDB",
  "Machine Learning",
  "Python",
  "TypeScript",
];

const carouselItems = [
  "👨‍💻 Find your perfect dev match!",
  "🤝 Collaborate on exciting projects.",
  "🚀 Launch your next startup idea.",
  "💬 Network with like-minded devs.",
];

const features = [
  {
    icon: <Users size={20} strokeWidth={1.75} />,
    title: "Match with Developers",
    description: "Find developers who share your tech stack and interests",
  },
  {
    icon: <BriefcaseBusiness size={20} strokeWidth={1.75} />,
    title: "Project Collaboration",
    description: "Start or join exciting projects that match your skills",
  },
  {
    icon: <Sprout size={20} strokeWidth={1.75} />,
    title: "Skill Growth",
    description: "Learn from peers and enhance your coding abilities",
  },
  {
    icon: <Network size={20} strokeWidth={1.75} />,
    title: "Network Building",
    description: "Build meaningful connections in the tech community",
  },
];

const Home = () => {
  const navigate = useNavigate();
  const userdata = useSelector((store) => store.user);

  const [displayText, setDisplayText] = useState("");
  const fullText = "Welcome to DevConnect ✨";
  const speed = 100;

  const [carouselIndex, setCarouselIndex] = useState(0);

  // Typing effect
  useEffect(() => {
    let timeoutId;
    let currentIndex = 0;

    const typeText = () => {
      if (currentIndex < fullText.length) {
        setDisplayText(fullText.substring(0, currentIndex + 1));
        currentIndex++;
        timeoutId = setTimeout(typeText, speed);
      }
    };

    typeText();
    return () => clearTimeout(timeoutId);
  }, []);

  // Carousel auto-rotation
  useEffect(() => {
    const rotationInterval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % carouselItems.length);
    }, 3000);

    return () => clearInterval(rotationInterval);
  }, []);

  return (
    <div className="min-h-dvh bg-base-200">
      {/* Hero Section */}
      <AIChatbot/>
      <div className="hero-glow pt-6 md:pt-8 pb-10 px-4 flex flex-col items-center justify-center gap-10">
        <motion.div
          className="w-full max-w-3xl pt-8 text-center"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: .22 }}
        >
          <h1
            className="min-h-[2.3em] md:min-h-[1.15em] text-balance mb-4"
          >
            {displayText}
          </h1>

          <p className="text-muted text-sm mb-6">
            Built by developers, for developers.
          </p>

          <motion.div
            key={carouselIndex}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: .22 }}
            className="text-lg text-base-content font-medium mb-6"
          >
            {carouselItems[carouselIndex]}
          </motion.div>

          <div className="mb-8 flex justify-center gap-3">
            <Link className="btn btn-primary" to={userdata ? "/feed" : "/login"}>Get started</Link>
            <a className="btn" href="#features">Explore</a>
          </div>
          <div className="overflow-hidden whitespace-nowrap mb-10">
            <motion.div
              className="inline-block motion-reduce:transform-none!"
              animate={{ x: ["0%", "-100%"] }}
              transition={{ repeat: Infinity, duration: 30, ease: "linear" }}
            >
              {tags.map((tag, idx) => (
                <span
                  key={idx}
                  className="skill-chip mx-1"
                >
                  #{tag}
                </span>
              ))}
            </motion.div>
          </div>
        </motion.div>
      </div>

      {/* Features Section */}
      <motion.section id="features"
        className="scroll-mt-14 py-10 px-4 md:px-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: .22 }}
      >
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-base-content mb-12">
            Why Choose DevConnect?
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, idx) => (
              <motion.div
                key={idx}
                className="panel p-6 hover:border-[#3A3A45]"
                whileHover={{ y: -1 }}
                transition={{ duration: .15 }}
              >
                <div className="mb-4 flex size-10 items-center justify-center rounded-lg bg-base-300 text-accent">{feature.icon}</div>
                <h3 className="text-xl font-semibold text-base-content mb-2">
                  {feature.title}
                </h3>
                <p className="text-muted">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Statistics Section */}
      <section className="py-10 px-4 md:px-6 bg-base-100">
        <div className="max-w-6xl mx-auto text-center">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6">
              <h3 className="font-mono text-3xl font-semibold text-accent mb-2">
                5000+
              </h3>
              <p className="text-muted">Active Developers</p>
            </div>
            <div className="p-6">
              <h3 className="font-mono text-3xl font-semibold text-accent mb-2">1000+</h3>
              <p className="text-muted">Successful Matches</p>
            </div>
            <div className="p-6">
              <h3 className="font-mono text-3xl font-semibold text-secondary mb-2">50+</h3>
              <p className="text-muted">Projects Launched</p>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA Section */}
      <section className="py-10 px-4 md:px-6">
        <div className="max-w-3xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-base-content mb-6">
            Ready to find your perfect dev match?
          </h2>
          <p className="text-muted mb-8">
            Join thousands of developers who have already found their ideal
            collaborators
          </p>

          <button
            onClick={() => {
              if (userdata) {
                navigate("/feed"); // logged in
              } else {
                navigate("/login"); // not logged in
              }
            }}
            className="btn btn-primary"
          >
            Get started
          </button>
        </div>
      </section>
    </div>
  );
};

export default Home;
