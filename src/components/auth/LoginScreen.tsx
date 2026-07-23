import React, { useState } from "react";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Cpu, Eye, EyeOff } from "lucide-react";

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleAuth = async (isLogin: boolean) => {
    try {
      setLoading(true);
      setError("");
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-black text-white bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900/20 via-black to-black">
      <Card className="w-[400px] border-blue-500/20 bg-black/50 backdrop-blur-xl">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-blue-500/10 flex items-center justify-center mb-4">
            <Cpu className="w-6 h-6 text-blue-400" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-white">Project MIRA</CardTitle>
          <CardDescription className="text-blue-200/60">Authenticate to access persistent memory</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && <div className="text-sm text-red-400 bg-red-400/10 p-2 rounded">{error}</div>}
          <div className="space-y-2">
            <Input
              type="email"
              placeholder="Email"
              className="bg-black/50 border-blue-500/20 text-white placeholder:text-blue-200/30"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2 relative">
            <Input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              className="bg-black/50 border-blue-500/20 text-white placeholder:text-blue-200/30 pr-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-blue-200/50 hover:text-blue-200 transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </CardContent>
        <CardFooter className="flex flex-col space-y-2">
          <Button
            className="w-full bg-blue-500 hover:bg-blue-600 text-white"
            onClick={() => handleAuth(true)}
            disabled={loading}
          >
            {loading ? "Authenticating..." : "Sign In"}
          </Button>
          <Button
            variant="outline"
            className="w-full border-blue-500/30 text-blue-400 hover:bg-blue-500/10"
            onClick={() => handleAuth(false)}
            disabled={loading}
          >
            Create Account
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
