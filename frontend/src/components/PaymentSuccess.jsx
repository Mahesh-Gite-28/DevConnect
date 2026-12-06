import { CheckCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

const PaymentSuccess = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] flex items-center justify-center px-4 py-6">
      
      <div className="panel max-w-[420px] w-full text-center p-6">
        
        {/* Success Icon */}
        <div className="flex justify-center">
          <div className="bg-success/10 p-4 rounded-full">
            <CheckCircle className="w-14 h-14 text-success" />
          </div>
        </div>

        {/* Heading */}
        <h2 className="text-3xl font-bold mt-6 text-success">
          Payment Successful
        </h2>

        {/* Description */}
        <p className="text-muted mt-3">
          Thank you for upgrading your <span className="font-semibold text-primary">DevConnect</span> membership.
        </p>

        {/* Info Box */}
        <div className="bg-base-300 rounded-lg p-3 mt-5 text-sm text-muted">
          Your membership will be activated within a few seconds.  
          Please don’t refresh the page.
        </div>

        {/* Button */}
        <button
          className="btn btn-primary w-full mt-6 rounded-xl shadow-md hover:shadow-lg transition-all duration-200"
          onClick={() => navigate("/profile")}
        >
          Go to Profile
        </button>

        {/* Footer Note */}
        <p className="text-xs text-muted mt-5">
          If your membership does not activate within 2 minutes, please contact support.
        </p>
      </div>
    </div>
  );
};

export default PaymentSuccess;
