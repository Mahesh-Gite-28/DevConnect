import { CheckCircle, Crown, Sparkles } from "lucide-react";
import { BASE_URL } from "../utils/constants";
import axios from "axios";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";

const handleBuyClick = async (planType) => {
  try {
    const order = await axios.post(
      BASE_URL + "/payment/create-checkout-session",
      { planType },
      { withCredentials: true }
    );

    window.location.href = order.data.url;
  } catch (error) {
    toast.error(error.response?.data?.message || "Something went wrong");
  }
};

const Membership = () => {
  const user = useSelector((store) => store.user);

  // 🟢 If user already premium → show active membership
  if (user?.membershipType !== "free") {
    return (
      <div className="min-h-[calc(100dvh-3.5rem)] flex items-center justify-center text-base-content px-4">
        <div
          className={`panel w-full max-w-md p-8 rounded-2xl text-center shadow-lg
          ${
            user.membershipType === "Gold"
              ? "border-[#D4AF37]"
              : "border-[#9CA3AF]"
          }`}
        >
          <h2 className="text-2xl font-bold mb-4 flex items-center justify-center gap-2">
            <Crown className="w-6 h-6 text-warning" />
            {user.membershipType} Membership Active
          </h2>

          <p className="text-muted mb-4">
            Your membership expires on:
          </p>

          <p className="text-lg font-semibold">
            {new Date(user.membershipExpiry).toDateString()}
          </p>
        </div>
      </div>
    );
  }

  // 🟢 If user is Free → show plans
  return (
    <div className="min-h-[calc(100dvh-3.5rem)] py-8 flex items-center justify-center px-4">
      <div className="max-w-6xl w-full">

        {/* Heading */}
        <div className="text-center mb-12">
          <h1 className="font-mono text-3xl font-semibold text-base-content">
            Upgrade Your <span className="text-accent">DevConnect</span>
          </h1>
          <p className="text-muted mt-3">
            Get more visibility & premium benefits.
          </p>
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

          {/* 🥈 Silver Plan */}
          <div className="panel relative p-6 border-[#9CA3AF]">
            <h2 className="text-2xl font-semibold text-base-content mb-2">
              Silver Membership
            </h2>

            <p className="text-muted mb-6">
              Better visibility & recognition
            </p>

            <div className="mb-6">
              <span className="font-mono text-3xl font-semibold text-base-content">₹499</span>
              <span className="text-muted"> / 3 months</span>
            </div>

            <ul className="space-y-3 text-muted">
              <li className="flex gap-2">
                <CheckCircle className="text-accent w-5 h-5" />
                Silver Badge on Profile
              </li>
              <li className="flex gap-2">
                <CheckCircle className="text-accent w-5 h-5" />
                Higher Feed Priority than Free Users
              </li>
              <li className="flex gap-2">
                <CheckCircle className="text-accent w-5 h-5" />
                Membership Expiry Tracking
              </li>
            </ul>

            <button
              onClick={() => handleBuyClick("Silver")}
              className="btn btn-outline border-primary text-accent hover:bg-primary hover:text-primary-content w-full mt-8"
            >
              Choose Silver
            </button>
          </div>

          {/* 🥇 Gold Plan */}
          <div className="panel relative p-6 border-[#D4AF37] shadow-[0_0_18px_rgba(212,175,55,.12)] lg:-translate-y-1">

            {/* Badge */}
            <div className="absolute -top-4 right-6 bg-base-200 text-warning px-4 py-1 rounded-full text-sm font-semibold flex items-center gap-1">
              <Sparkles className="w-4 h-4" />
              Most Popular
            </div>

            <h2 className="text-2xl font-bold flex items-center gap-2 mb-2">
              <Crown className="w-6 h-6" />
              Gold Membership
            </h2>

            <p className="opacity-80 mb-6">
              Maximum visibility & premium look
            </p>

            <div className="mb-6">
              <span className="font-mono text-3xl font-semibold">₹999</span>
              <span className="opacity-80"> / 6 months</span>
            </div>

            <ul className="space-y-3 font-medium">
              <li className="flex gap-2">
                <CheckCircle className="w-5 h-5" />
                Gold Premium Badge
              </li>
              <li className="flex gap-2">
                <CheckCircle className="w-5 h-5" />
                Highest Feed Priority
              </li>
              <li className="flex gap-2">
                <CheckCircle className="w-5 h-5" />
                Membership Expiry Countdown
              </li>
              <li className="flex gap-2">
                <CheckCircle className="w-5 h-5" />
                Highlighted Premium Profile Card
              </li>
            </ul>

            <button
              onClick={() => handleBuyClick("Gold")}
              className="btn btn-primary w-full mt-8"
            >
              Go Gold 🚀
            </button>
          </div>

        </div>
      </div>
    </div>
  );
};

export default Membership;
