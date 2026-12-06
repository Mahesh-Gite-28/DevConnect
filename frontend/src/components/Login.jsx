import { useState } from "react";
import axios from "axios";
import { useDispatch } from "react-redux";
import { addUser } from "../utils/userSlice";
import { useNavigate } from "react-router-dom";
import { BASE_URL } from "../utils/constants";
import { Eye, EyeOff, GitBranch, Code2, Braces } from "lucide-react";
import toast from "react-hot-toast";

const Login = () => {
  const [emailID, setemailID] = useState("");
  const [password, setpassword] = useState("");

  const [firstName, setfirstName] = useState("");
  const [lastName, setlastName] = useState("");

  const [isLogin, setisLogin] = useState(true);
  const [error, Seterror] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const dispatch = useDispatch();
  const navigate = useNavigate();

  const onSubmitHandler = async () => {
  try {
    Seterror("");

    if (isLogin) {

      const res = await axios.post(
        BASE_URL + "/login",
        { emailID, password },
        { withCredentials: true }
      );

      dispatch(addUser(res.data));

      toast.success("Login successful");

      setTimeout(() => {
        navigate("/feed");
      }, 200);

    } else {

      const res = await axios.post(
        BASE_URL + "/signup",
        { firstName, lastName, emailID, password },
        { withCredentials: true }
      );

      dispatch(addUser(res.data));

      toast.success("Account created successfully");

      setTimeout(() => {
        navigate("/profile");
      }, 200);
    }
  } catch (error) {
    const backendError =
      error?.response?.data?.errors ||
      error?.response?.data?.message ||
      error?.response?.data ||
      "Invalid email or password";

    toast.error(backendError);
    Seterror(backendError);
  }
};


  return (
    <div className="min-h-[calc(100dvh-3.5rem)] flex items-center justify-center gap-12 px-4 py-8 md:px-6">
      <aside className="hero-glow hidden min-h-96 w-full max-w-sm flex-col justify-end rounded-[20px] border border-line p-8 md:flex">
        <div aria-hidden="true" className="brand-network">
          <div className="brand-node"><Code2 size={20} /></div>
          <div className="brand-node"><GitBranch size={20} /></div>
          <div className="brand-node"><Braces size={20} /></div>
          <img src="/DevLogo.png" alt="" className="relative size-14 rounded-full border border-line" />
        </div>
        <h1>Dev<span className="text-accent">Connect</span></h1>
        <p className="mt-3 text-muted">Find developers who share your stack. Build something together.</p>
      </aside>
      <div className="w-full max-w-[400px]">
        <div className="card panel">
          <div className="card-body gap-4">
            {/* Header */}
            <div className="text-center">
              <h2 className="text-3xl font-bold text-base-content">
                {isLogin ? "Welcome Back" : "Create Account"}
              </h2>
              <p className="text-muted mt-1 text-sm">
                {isLogin
                  ? "Login to continue your journey"
                  : "Join DevConnect and start connecting"}
              </p>
            </div>

            <div className="space-y-3">
              {/* 🔹 SIGNUP EXTRA FIELDS */}
              {!isLogin && (
                <>
                  <input
                    type="text"
                    aria-label="First name" placeholder="First name"
                    value={firstName}
                    onChange={(e) => setfirstName(e.target.value)}
                    className="input input-bordered w-full bg-base-100 border-line text-base-content placeholder-muted"
                  />
                  <input
                    type="text"
                    aria-label="Last name" placeholder="Last name"
                    value={lastName}
                    onChange={(e) => setlastName(e.target.value)}
                    className="input input-bordered w-full bg-base-100 border-line text-base-content placeholder-muted"
                  />
                </>
              )}

              {/* 🔹 EMAIL */}
              <input
                type="email"
                aria-label="Email" placeholder="Email"
                value={emailID}
                onChange={(e) => setemailID(e.target.value)}
                className="input input-bordered w-full bg-base-100 border-line text-base-content placeholder-muted"
              />

              {/* 🔹 PASSWORD */}
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  aria-label="Password" placeholder="Password"
                  value={password}
                  onChange={(e) => setpassword(e.target.value)}
                  className="input input-bordered w-full bg-base-100 border-line text-base-content placeholder-muted pr-12"
                />
                <button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-3 flex items-center text-muted hover:text-base-content"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {error && (
                <p className="text-error text-sm text-center">{error}</p>
              )}

              <button
                className="btn btn-primary w-full mt-2"
                onClick={onSubmitHandler}
              >
                {isLogin ? "Login" : "Sign Up"}
              </button>
            </div>

            {/* Toggle */}
            <div className="text-center text-sm text-muted mt-2">
              {isLogin ? (
                <>
                  New user?
                  <button
                    onClick={() => {
                      setisLogin(false);
                      Seterror("");
                    }}
                    className="ml-1 font-semibold text-accent hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already registered?
                  <button
                    onClick={() => {
                      setisLogin(true);
                      Seterror("");
                    }}
                    className="ml-1 font-semibold text-accent hover:underline"
                  >
                    Log in
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
