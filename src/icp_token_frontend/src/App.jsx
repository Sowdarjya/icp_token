import React, { useState, useEffect } from "react";
import { AuthClient } from "@dfinity/auth-client";
import { Actor, HttpAgent } from "@dfinity/agent";
import { Principal } from "@dfinity/principal";
import {
  Wallet,
  Plus,
  Send,
  Gift,
  User,
  LogOut,
  Coins,
  Users,
} from "lucide-react";

const CANISTER_ID =
  process.env.CANISTER_ID_ICP_TOKEN_BACKEND || "uxrrr-q7777-77774-qaaaq-cai";
const II_URL = `https://identity.ic0.app/#authorize`;

const idlFactory = ({ IDL }) => {
  const TransferResult = IDL.Record({
    success: IDL.Bool,
    message: IDL.Text,
  });

  const UserBalance = IDL.Record({
    user: IDL.Principal,
    balance: IDL.Nat,
  });

  return IDL.Service({
    name: IDL.Func([], [IDL.Text], ["query"]),
    symbol: IDL.Func([], [IDL.Text], ["query"]),
    total_supply: IDL.Func([], [IDL.Nat], ["query"]),
    balance_of: IDL.Func([IDL.Principal], [IDL.Nat], ["query"]),
    creator: IDL.Func([], [IDL.Opt(IDL.Principal)], ["query"]),
    get_all_users: IDL.Func([], [IDL.Vec(UserBalance)], ["query"]),
    get_users_count: IDL.Func([], [IDL.Nat32], ["query"]),
    transfer: IDL.Func([IDL.Principal, IDL.Nat], [TransferResult], []),
    mint: IDL.Func([IDL.Principal, IDL.Nat], [TransferResult], []),
    claim_airdrop: IDL.Func([IDL.Nat], [TransferResult], []),
  });
};

function App() {
  const [authClient, setAuthClient] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [principal, setPrincipal] = useState("");
  const [backend, setBackend] = useState(null);
  const [loading, setLoading] = useState(false);
  const [balance, setBalance] = useState(0);
  const [totalSupply, setTotalSupply] = useState(0);
  const [tokenName, setTokenName] = useState("");
  const [tokenSymbol, setTokenSymbol] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [mintTo, setMintTo] = useState("");
  const [mintAmount, setMintAmount] = useState("");
  const [airdropAmount, setAirdropAmount] = useState("100");
  const [message, setMessage] = useState("");
  const [allUsers, setAllUsers] = useState([]);
  const [usersCount, setUsersCount] = useState(0);
  const [showUsers, setShowUsers] = useState(false);

  useEffect(() => {
    initAuth();
  }, []);

  const createAgent = async (identity) => {
    const agent = new HttpAgent({
      identity,
      host:
        process.env.DFX_NETWORK === "local"
          ? "http://127.0.0.1:4943"
          : undefined,
      fetchRootKey: process.env.DFX_NETWORK === "local",
      verifyQuerySignatures: process.env.DFX_NETWORK !== "local",
    });
    if (process.env.DFX_NETWORK === "local") {
      await agent.fetchRootKey();
    }
    return agent;
  };

  const initAuth = async () => {
    const client = await AuthClient.create();
    setAuthClient(client);

    if (await client.isAuthenticated()) {
      const identity = client.getIdentity();
      setPrincipal(identity.getPrincipal().toString());
      setIsAuthenticated(true);

      const agent = await createAgent(identity);
      const backendActor = Actor.createActor(idlFactory, {
        agent,
        canisterId: CANISTER_ID,
      });
      setBackend(backendActor);
      await loadTokenData(backendActor, identity.getPrincipal());
      await loadUsersData(backendActor);
    }
  };

  const login = async () => {
    if (!authClient) return;
    setLoading(true);
    await authClient.login({
      identityProvider: II_URL,
      onSuccess: async () => {
        const identity = authClient.getIdentity();
        setPrincipal(identity.getPrincipal().toString());
        setIsAuthenticated(true);

        const agent = await createAgent(identity);
        const backendActor = Actor.createActor(idlFactory, {
          agent,
          canisterId: CANISTER_ID,
        });
        setBackend(backendActor);
        await loadTokenData(backendActor, identity.getPrincipal());
        await loadUsersData(backendActor);
        setLoading(false);
      },
      onError: (err) => {
        console.error("Login failed", err);
        setLoading(false);
      },
    });
  };

  const logout = async () => {
    if (authClient) {
      await authClient.logout();
      setIsAuthenticated(false);
      setPrincipal("");
      setBackend(null);
      setBalance(0);
      setTotalSupply(0);
      setTokenName("");
      setTokenSymbol("");
      setMessage("");
      setAllUsers([]);
      setUsersCount(0);
    }
  };

  const loadTokenData = async (actor, principalObj) => {
    try {
      const [name, symbol, supply, userBalance] = await Promise.all([
        actor.name(),
        actor.symbol(),
        actor.total_supply(),
        actor.balance_of(principalObj),
      ]);
      setTokenName(name);
      setTokenSymbol(symbol);
      setTotalSupply(Number(supply));
      setBalance(Number(userBalance));
    } catch (e) {
      console.error("Error loading token data:", e);
      setMessage("Error loading token data");
    }
  };

  const loadUsersData = async (actor) => {
    try {
      const [users, count] = await Promise.all([
        actor.get_all_users(),
        actor.get_users_count(),
      ]);
      setAllUsers(
        users.map((user) => ({
          principal: user.user.toString(),
          balance: Number(user.balance),
        }))
      );
      setUsersCount(Number(count));
    } catch (e) {
      console.error("Error loading users data:", e);
    }
  };

  const handleAction = async (actionFn, ...args) => {
    if (!backend) return;
    setLoading(true);
    setMessage("");
    try {
      const result = await actionFn(...args);
      setMessage(result.message);
      if (result.success) {
        await loadTokenData(backend, authClient.getIdentity().getPrincipal());
        await loadUsersData(backend);
      }
    } catch (e) {
      setMessage(`Action failed: ${e.message}`);
    }
    setLoading(false);
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <Coins className="mx-auto h-16 w-16 text-indigo-600" />
          <h1 className="text-3xl font-bold text-gray-900 mt-4">EduCoin</h1>
          <p className="text-gray-600 mt-2">Educational Token Platform</p>
          <button
            onClick={login}
            disabled={loading}
            className="mt-6 w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white font-semibold py-3 px-6 rounded-lg transition duration-200 flex items-center justify-center gap-2"
          >
            {loading ? (
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
            ) : (
              <>
                <User className="h-5 w-5" />
                Login with Internet Identity
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-6 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <Coins className="h-8 w-8 text-indigo-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{tokenName}</h1>
              <p className="text-gray-600">{tokenSymbol} Token</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-2 bg-red-100 hover:bg-red-200 text-red-700 px-4 py-2 rounded-lg transition duration-200"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>

        {/* Balances and Users Count */}
        <div className="grid md:grid-cols-3 gap-6 mb-6">
          <div className="bg-white rounded-2xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Wallet className="h-8 w-8 text-green-600" />
              <h2 className="text-xl font-semibold text-gray-900">
                Your Balance
              </h2>
            </div>
            <p className="text-3xl font-bold text-green-600">
              {balance.toLocaleString()} {tokenSymbol}
            </p>
          </div>
          <div className="bg-white rounded-2xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Coins className="h-8 w-8 text-blue-600" />
              <h2 className="text-xl font-semibold text-gray-900">
                Total Supply
              </h2>
            </div>
            <p className="text-3xl font-bold text-blue-600">
              {totalSupply.toLocaleString()} {tokenSymbol}
            </p>
          </div>
          <div className="bg-white rounded-2xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Users className="h-8 w-8 text-purple-600" />
              <h2 className="text-xl font-semibold text-gray-900">
                Total Users
              </h2>
            </div>
            <p className="text-3xl font-bold text-purple-600">
              {usersCount.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Message */}
        {message && (
          <div
            className={`mb-6 p-4 rounded-lg ${
              /successful|Minted|Airdropped/.test(message)
                ? "bg-green-100 text-green-700 border border-green-200"
                : "bg-red-100 text-red-700 border border-red-200"
            }`}
          >
            {message}
          </div>
        )}

        {/* Users List Toggle */}
        <div className="mb-6">
          <button
            onClick={() => setShowUsers(!showUsers)}
            className="bg-white rounded-2xl shadow-lg p-6 w-full flex items-center justify-between hover:shadow-xl transition duration-200"
          >
            <div className="flex items-center gap-3">
              <Users className="h-6 w-6 text-indigo-600" />
              <h3 className="text-lg font-semibold text-gray-900">
                All Users & Balances ({usersCount})
              </h3>
            </div>
            <div
              className={`transform transition-transform duration-200 ${
                showUsers ? "rotate-180" : ""
              }`}
            >
              ▼
            </div>
          </button>

          {showUsers && (
            <div className="bg-white rounded-2xl shadow-lg mt-4 overflow-hidden">
              <div className="max-h-96 overflow-y-auto">
                {allUsers.length > 0 ? (
                  <table className="w-full">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Principal ID
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Balance ({tokenSymbol})
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {allUsers.map((user, index) => (
                        <tr
                          key={user.principal}
                          className={
                            index % 2 === 0 ? "bg-white" : "bg-gray-50"
                          }
                        >
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-900">
                            <div className="flex items-center">
                              {user.principal === principal && (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 mr-2">
                                  You
                                </span>
                              )}
                              <span title={user.principal}>
                                {user.principal}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 text-right font-semibold">
                            {user.balance.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    No users found
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Transfer */}
          <div className="bg-white rounded-2xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Send className="h-6 w-6 text-blue-600" />
              <h3 className="text-lg font-semibold text-gray-900">
                Transfer Tokens
              </h3>
            </div>
            <input
              type="text"
              placeholder="Recipient Principal"
              value={transferTo}
              onChange={(e) => setTransferTo(e.target.value)}
              className="mb-3 w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="number"
              placeholder="Amount"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              className="mb-4 w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={() =>
                handleAction(
                  backend.transfer,
                  Principal.fromText(transferTo),
                  BigInt(transferAmount)
                )
              }
              disabled={loading || !transferTo || !transferAmount}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-3 rounded-lg"
            >
              {loading ? "Processing..." : "Transfer"}
            </button>
          </div>

          {/* Mint */}
          <div className="bg-white rounded-2xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Plus className="h-6 w-6 text-purple-600" />
              <h3 className="text-lg font-semibold text-gray-900">
                Mint Tokens
              </h3>
            </div>
            <input
              type="text"
              placeholder="Recipient Principal"
              value={mintTo}
              onChange={(e) => setMintTo(e.target.value)}
              className="mb-3 w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
            />
            <input
              type="number"
              placeholder="Amount"
              value={mintAmount}
              onChange={(e) => setMintAmount(e.target.value)}
              className="mb-4 w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
            />
            <button
              onClick={() =>
                handleAction(
                  backend.mint,
                  Principal.fromText(mintTo),
                  BigInt(mintAmount)
                )
              }
              disabled={loading || !mintTo || !mintAmount}
              className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-purple-400 text-white font-semibold py-3 rounded-lg"
            >
              {loading ? "Processing..." : "Mint Tokens"}
            </button>
          </div>

          {/* Airdrop */}
          <div className="bg-white rounded-2xl shadow-lg p-6">
            <div className="flex items-center gap-3 mb-4">
              <Gift className="h-6 w-6 text-green-600" />
              <h3 className="text-lg font-semibold text-gray-900">
                Claim Airdrop
              </h3>
            </div>
            <input
              type="number"
              placeholder="Amount"
              value={airdropAmount}
              onChange={(e) => setAirdropAmount(e.target.value)}
              className="mb-4 w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
            />
            <button
              onClick={() =>
                handleAction(backend.claim_airdrop, BigInt(airdropAmount))
              }
              disabled={loading || !airdropAmount}
              className="w-full bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-semibold py-3 rounded-lg"
            >
              {loading ? "Processing..." : "Claim Airdrop"}
            </button>
            <p className="mt-2 text-sm text-gray-600">
              * One-time airdrop per account
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
