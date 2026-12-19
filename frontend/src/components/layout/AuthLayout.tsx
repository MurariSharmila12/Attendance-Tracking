import React from 'react';
import { BrandLogo } from '../common/BrandLogo';
import caliboWordmark from '../../assets/branding/calibo-wordmark.png';
import loginGradientBg from '../../assets/backgrounds/login-gradient-bg.jpg';
import loginFullBg from '../../assets/backgrounds/login-full-bg.png';
import loginPageImage from '../../assets/branding/login-page-image.png';

interface AuthLayoutProps {
  heading?: string;
  subheading?: string;
  variant?: 'centered' | 'split';
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  heading = 'Attendance Tracking',
  subheading,
  variant = 'centered',
  children,
}) => {
  if (variant === 'split') {
    return (
      <div
        className="min-h-screen min-h-[100dvh] w-full flex flex-col lg:flex-row items-center justify-center lg:justify-end px-4 py-4 sm:px-6 lg:px-10 lg:py-4 bg-no-repeat bg-cover lg:bg-[length:auto_100%] bg-left"
        style={{
          backgroundImage: `url(${loginFullBg})`,
          backgroundColor: '#133C86',
        }}
      >
        {/* Mobile/Tablet Illustration (desktop uses the unified full-screen background directly) */}
        <div className="w-full max-w-[520px] mb-5 lg:hidden">
          <img
            src={loginPageImage}
            alt="Calibo Attendance Tracking System"
            className="w-full max-h-[260px] sm:max-h-[340px] object-contain mx-auto select-none"
          />
        </div>

        {/* Right Side: Floating White Login Card + Footer over the Single Unified Background */}
        <section className="w-full lg:w-[44%] flex flex-col items-center justify-center">
          <div className="w-full max-w-[400px] flex flex-col items-center">
            <div className="w-full bg-white rounded-[18px] border border-white/80 shadow-[0_22px_50px_-12px_rgba(10,24,61,0.38),0_4px_14px_-2px_rgba(10,24,61,0.16)] overflow-hidden">
              <div className="h-[3px] w-full bg-gradient-to-r from-[#11A9A6] via-[#087F9B] to-[#1D2B7B]" />

              <div className="px-6 py-5 sm:px-7 sm:py-5">
                <div className="flex flex-col items-center text-center mb-3.5">
                  <div className="mb-2">
                    <BrandLogo variant="auth" />
                  </div>
                  <h1 className="text-[21px] sm:text-[22px] font-bold text-[#14244A] tracking-[-0.015em] leading-tight">
                    {heading}
                  </h1>
                  {subheading && (
                    <p className="mt-1 text-[13px] font-normal text-[#64748B]">
                      {subheading}
                    </p>
                  )}
                </div>

                {children}
              </div>
            </div>

            <footer className="mt-3 text-center text-[11.5px] font-medium text-white/90 drop-shadow-[0_1px_2px_rgba(10,20,50,0.4)]">
              © {new Date().getFullYear()} Calibo AI Academy. All rights reserved.
            </footer>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div
      className="auth-bg relative min-h-screen min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-4 sm:px-6 sm:py-5"
      style={{ backgroundImage: `url(${loginGradientBg})` }}
    >
      <main className="relative z-10 w-full max-w-[392px] flex flex-col items-center">
        <img
          src={caliboWordmark}
          alt="Calibo"
          className="h-[46px] sm:h-[54px] w-auto object-contain mb-4 sm:mb-5 select-none pointer-events-none drop-shadow-[0_2px_8px_rgba(10,24,61,0.18)]"
        />

        <div className="w-full bg-white rounded-[17px] border border-white/80 shadow-[0_20px_48px_-12px_rgba(10,24,61,0.38),0_4px_14px_-2px_rgba(10,24,61,0.18)] overflow-hidden">
          <div className="h-[2.5px] w-full bg-gradient-to-r from-[#1D2B7B] via-[#2946AC] to-[#13B5B1]" />

          <div className="px-[26px] py-[22px] sm:px-[28px] sm:py-[24px]">
            <div className="flex flex-col items-center text-center mb-[18px]">
              <div className="mb-[12px]">
                <BrandLogo variant="auth" />
              </div>
              <h1 className="text-[22px] sm:text-[23px] font-bold text-[#14244A] tracking-[-0.015em] leading-tight">
                {heading}
              </h1>
              {subheading && (
                <p className="mt-[5px] text-[13.5px] font-normal text-[#64748B]">
                  {subheading}
                </p>
              )}
            </div>

            {children}
          </div>
        </div>

        <footer className="mt-3.5 text-center text-[11.5px] font-medium text-white/95 drop-shadow-[0_1px_2px_rgba(10,20,50,0.45)]">
          © {new Date().getFullYear()} Calibo AI Academy. All rights reserved.
        </footer>
      </main>
    </div>
  );
};
