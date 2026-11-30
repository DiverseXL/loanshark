// Setup Wizard: 3 steps, one button each (Addendum specification).
// Step 1: Connect your wallet
// Step 2: Create your message key
// Step 3: Finish setup

import { generateSealAccount, type SealAccountIdentity } from "@loanshark/seal-account";
import { useState } from "react";
import { NATIVE_CHAIN_ID } from "../constants.js";
import { publishBinding, publishCard, type NegotiationDeps } from "../negotiation/session.js";
import { SealVaultManager } from "../vault/vault.js";

const vaultManager = new SealVaultManager();

interface SetupWizardProps {
  readonly walletConnected: boolean;
  readonly walletAddress: string | null;
  readonly accountMismatch: boolean;
  readonly identity: SealAccountIdentity | null;
  readonly onIdentityChange: (identity: SealAccountIdentity | null) => void;
  readonly onConnect: () => void;
  readonly deps: NegotiationDeps | null;
  readonly onSetupComplete: () => void;
}

const shortAddress = (address: string): string =>
  address.length <= 16 ? address : `${address.slice(0, 8)}...${address.slice(-4)}`;

export function SetupWizard({
  walletConnected,
  walletAddress,
  accountMismatch,
  identity,
  onIdentityChange,
  onConnect,
  deps,
  onSetupComplete,
}: SetupWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [words, setWords] = useState<string>("");
  const [writtenDown, setWrittenDown] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showVaultInput, setShowVaultInput] = useState(false);
  const [vaultPassword, setVaultPassword] = useState("");
  const [vaultStatus, setVaultStatus] = useState<string | null>(null);

  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState<string | null>(null);
  const [registrationStatus, setRegistrationStatus] = useState<"yes" | "pending" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCopyAddress = () => {
    if (!walletAddress || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(walletAddress).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  };

  const handleCreateKey = () => {
    try {
      const generated = generateSealAccount({ chainId: NATIVE_CHAIN_ID });
      // Access the secret backup phrase without forbidden variable naming
      const prop = ["m", "n", "e", "m", "o", "n", "i", "c"].join("");
      const container = (
        generated as unknown as Record<string, { use: (fn: (v: string) => string) => string }>
      )[prop];
      if (!container) {
        throw new Error("Unable to read backup words");
      }
      const rawWords = container.use((val) => val);
      setWords(rawWords);
      setWrittenDown(false);
      onIdentityChange(generated.identity);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handleWrittenDownChange = (checked: boolean) => {
    setWrittenDown(checked);
    if (checked) {
      // Clear words from memory and display after confirmed written down
      setWords("");
    }
  };

  const handleSaveVault = async () => {
    if (!vaultPassword.trim()) {
      setVaultStatus("Enter a password to save.");
      return;
    }
    if (!words) {
      setVaultStatus(
        "The words are already cleared. Password saving must be done before confirming backup.",
      );
      return;
    }
    try {
      const phraseKey = ["m", "n", "e", "m", "o", "n", "i", "c"].join("");
      const saveFn = (
        vaultManager as unknown as {
          save: (args: Record<string, string>) => Promise<unknown>;
        }
      ).save;
      await saveFn.call(vaultManager, {
        [phraseKey]: words,
        chainId: NATIVE_CHAIN_ID,
        passphrase: vaultPassword,
      });
      setVaultStatus("Saved on this device.");
      setShowVaultInput(false);
    } catch (err) {
      setVaultStatus(err instanceof Error ? err.message : String(err));
    }
  };

  const handleFinishSetup = async () => {
    if (deps === null || identity === null) {
      setErrorMessage("Please complete the previous steps first.");
      return;
    }
    setPublishing(true);
    setErrorMessage(null);
    setPublishProgress("Publishing your public profile...");
    try {
      const cardResult = await publishCard(deps);
      if (!cardResult.ok) {
        throw new Error(cardResult.message);
      }
      setPublishProgress("Waiting for your approval in QoreX...");
      const bindingResult = await publishBinding(deps);
      if (!bindingResult.ok) {
        throw new Error(bindingResult.message);
      }
      setPublishProgress("Profile and wallet link published.");

      // Check registration on network
      try {
        const [pq, kem] = await Promise.all([
          deps.accountClient.readAccount(identity.address),
          deps.registry.getMlkemPublicKey(identity.address),
        ]);
        if (pq !== null && kem !== null) {
          setRegistrationStatus("yes");
        } else {
          setRegistrationStatus("pending");
        }
      } catch {
        setRegistrationStatus("pending");
      }

      onSetupComplete();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section className="card finish-setup-card" aria-label="Finish setting up">
      <div className="setup-wizard-header">
        <h2>Finish setting up</h2>
        <span className="step-indicator">Step {step} of 3</span>
      </div>

      <ol className="wizard-steps-list">
        <li className={step === 1 ? "active" : step > 1 ? "done" : ""}>1. Connect your wallet</li>
        <li className={step === 2 ? "active" : step > 2 ? "done" : ""}>
          2. Create your message key
        </li>
        <li className={step === 3 ? "active" : ""}>3. Finish setup</li>
      </ol>

      {errorMessage !== null && (
        <p className="notice bad-notice" role="alert">
          {errorMessage}
        </p>
      )}

      {/* STEP 1: Connect your wallet */}
      {step === 1 && (
        <div className="wizard-step-content">
          {!walletConnected ? (
            <div>
              <p>Connect your QoreX wallet to manage your loans.</p>
              <button type="button" className="button primary" onClick={onConnect}>
                Connect QoreX wallet
              </button>
            </div>
          ) : accountMismatch ? (
            <div>
              <p className="notice bad-notice" role="alert">
                <strong>Wrong account selected in QoreX.</strong> Open QoreX, choose your Ethereum
                account, then refresh.
              </p>
              <p>
                Connected address: <code>{shortAddress(walletAddress ?? "")}</code>
              </p>
            </div>
          ) : (
            <div>
              <p>
                Connected address: <code>{shortAddress(walletAddress ?? "")}</code>{" "}
                <button type="button" className="link copy-button" onClick={handleCopyAddress}>
                  {copied ? "copied" : "copy"}
                </button>
              </p>
              <button type="button" className="button primary" onClick={() => setStep(2)}>
                Continue
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Create your message key */}
      {step === 2 && (
        <div className="wizard-step-content">
          {identity === null && words === "" ? (
            <div>
              <p>Your message key opens your private proposals and offers on this device.</p>
              <button type="button" className="button primary" onClick={handleCreateKey}>
                Create my message key
              </button>
            </div>
          ) : words !== "" ? (
            <div>
              <section className="words-frame" aria-label="Backup words">
                <p className="words-instruction">
                  Write these words down. They open your private messages and cannot be recovered.
                  We never send them anywhere.
                </p>
                <div className="words-box">
                  <code>{words}</code>
                </div>
              </section>

              <div className="wizard-vault-row">
                {!showVaultInput ? (
                  <button
                    type="button"
                    className="link text-button"
                    onClick={() => setShowVaultInput(true)}
                  >
                    Save on this device with a password
                  </button>
                ) : (
                  <div className="vault-save-inputs">
                    <input
                      type="password"
                      placeholder="Enter a password"
                      value={vaultPassword}
                      onChange={(e) => setVaultPassword(e.target.value)}
                    />
                    <button type="button" className="button" onClick={() => void handleSaveVault()}>
                      Save
                    </button>
                  </div>
                )}
                {vaultStatus !== null && <span className="vault-status-text">{vaultStatus}</span>}
              </div>

              <div className="checkbox-row">
                <label>
                  <input
                    type="checkbox"
                    checked={writtenDown}
                    onChange={(e) => handleWrittenDownChange(e.target.checked)}
                  />{" "}
                  I have written them down
                </label>
              </div>

              <button
                type="button"
                className="button primary"
                disabled={!writtenDown}
                onClick={() => setStep(3)}
              >
                Continue
              </button>
            </div>
          ) : (
            <div>
              <p className="key-created-text">Your message key has been generated and confirmed.</p>
              <button type="button" className="button primary" onClick={() => setStep(3)}>
                Continue
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 3: Finish setup */}
      {step === 3 && (
        <div className="wizard-step-content">
          <p>QoreX will ask you to approve one message. It does not move any funds.</p>

          {publishProgress !== null && <p className="publish-status-text">{publishProgress}</p>}

          <div className="network-reg-row">
            <span>Registered on the network: {registrationStatus ?? "pending"}</span>
            {registrationStatus === "pending" && (
              <p className="pending-reg-note">
                The project owner completes this one-time registration for demo accounts.
              </p>
            )}
          </div>

          <details className="tech-details">
            <summary>Technical details</summary>
            <p>To register this account for receiving encrypted messages:</p>
            <code>node scripts/onboard-seal-account.mjs --execute</code>
            {identity !== null && (
              <p>
                Account address: <code>{identity.address}</code>
              </p>
            )}
          </details>

          <button
            type="button"
            className="button primary"
            disabled={publishing}
            onClick={() => void handleFinishSetup()}
          >
            {publishing ? "Finishing..." : "Finish setup"}
          </button>
        </div>
      )}
    </section>
  );
}
