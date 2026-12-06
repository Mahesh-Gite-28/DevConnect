import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

const Error = () => {
  const navigate = useNavigate();
  const user = useSelector((store) => store.user);

  const handleReload = () => {
    if (user) {
      navigate("/feed", { replace: true });
    } else {
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] dot-grid flex items-center justify-center px-4">
      <div className="panel max-w-md p-6 text-center">
        <img
          src="/shark.jpg"
          alt="Unexpected error"
          className="mx-auto mb-6 w-full max-w-[280px] rounded-2xl"
        />

        <p className="mb-2 font-mono text-accent">404</p>
        <h1 className="text-3xl font-semibold text-base-content mb-3">
          Page not found
        </h1>

        <p className="text-muted text-base mb-6">
          The page you’re trying to visit doesn’t exist.
        </p>

        <button
          onClick={handleReload}
          className="btn btn-primary"
        >
          Reload
        </button>
        <Link className="btn ml-2" to="/">Home</Link>
      </div>
    </div>
  );
};

export default Error;
