require("dotenv").config();
const vault = require("node-vault");
const express = require("express");
const cors = require("cors");
const itemRoutes = require("./routes/itemRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

let _baoClient = null;
let _initPromise = null;

function renewTokenPeriodically(client, initialLeaseDuration) {
  let leaseDuration = initialLeaseDuration;

  const schedule = () => {
    const delayMs = leaseDuration * 0.8 * 1000;
    setTimeout(async () => {
      try {
        console.log("Renewing token...");
        const response = await client.tokenRenewSelf({});
        leaseDuration = response.auth.lease_duration;
        console.log(
          `Token renewed successfully. New lease duration: ${leaseDuration}s`,
        );
        schedule();
      } catch (e) {
        console.error(
          `Failed to renew token: ${e.message}. The client will re-authenticate on the next request.`,
        );
        // Clear the global client so getClient() triggers a fresh login on the next request.
        _baoClient = null;
      }
    }, delayMs);
  };

  schedule();
}

async function initClient() {
  console.log("Initializing or re-authenticating OpenBao client...");
  const url = process.env.BAO_ADDR;
  const authMethod = (process.env.BAO_AUTH || "token").trim().toLowerCase();

  const client = vault({ endpoint: url });

  if (authMethod === "approle") {
    const roleId = process.env.BAO_ROLE_ID;
    const secretId = process.env.BAO_SECRET_ID;
    if (!roleId || !secretId) {
      throw new Error("BAO_ROLE_ID or BAO_SECRET_ID is not set");
    }

    const response = await client.approleLogin({
      role_id: roleId,
      secret_id: secretId,
    });
    const authInfo = response.auth || {};
    const token = authInfo.client_token;

    if (!token) {
      throw new Error("Failed to obtain AppRole token from OpenBao");
    }
    client.token = token;

    if (authInfo.renewable && authInfo.lease_duration) {
      console.log(
        `Token is renewable. Lease duration: ${authInfo.lease_duration} seconds.`,
      );
      renewTokenPeriodically(client, authInfo.lease_duration);
    } else if (authInfo.renewable) {
      console.log(
        "Token is marked as renewable, but no lease duration was provided.",
      );
    } else {
      console.log("Token is not renewable.");
    }
  } else {
    const token = process.env.BAO_TOKEN;
    if (!token) {
      throw new Error("BAO_TOKEN is not set");
    }
    client.token = token;
  }

  if (!client.token) {
    throw new Error("Failed to authenticate with OpenBao");
  }

  return client;
}

async function getClient() {
  // Fast path: client already initialized with a token.
  if (_baoClient && _baoClient.token) {
    return _baoClient;
  }

  // Deduplicate concurrent initialization calls with a shared promise.
  if (!_initPromise) {
    _initPromise = initClient()
      .then((client) => {
        _baoClient = client;
        _initPromise = null;
        return client;
      })
      .catch((err) => {
        _initPromise = null;
        throw err;
      });
  }

  return _initPromise;
}

async function readSecret(client) {
  const mount = process.env.BAO_MOUNT || "secret";
  const path = process.env.BAO_PATH || "app";

  // KV v2 data lives under {mount}/data/{path}.
  const response = await client.read(`${mount}/data/${path}`);
  return response.data.data;
}

async function readDbCreds(client) {
  const mount = process.env.BAO_DB_MOUNT || "database";
  const role = process.env.BAO_DB_ROLE;
  if (!role) {
    throw new Error("BAO_DB_ROLE is not set");
  }

  const response = await client.read(`${mount}/creds/${role}`);
  return {
    username: response.data.username,
    password: response.data.password,
    lease_id: response.lease_id,
    lease_duration: response.lease_duration,
    renewable: response.renewable,
  };
}

app.get("/secret", async (req, res) => {
  try {
    const client = await getClient();
    const data = await readSecret(client);
    res.json({ secret: data });
  } catch (e) {
    console.error(`Error processing /secret request: ${e.message}`);
    res.status(500).json({ error: e.message });
  }
});

app.get("/db-creds", async (req, res) => {
  try {
    const client = await getClient();
    const data = await readDbCreds(client);
    res.json(data);
  } catch (e) {
    console.error(`Error processing /db-creds request: ${e.message}`);
    res.status(500).json({ error: e.message });
  }
});

// Routes
app.use("/api/items", itemRoutes);

// Health check endpoint
app.get("/", (req, res) => {
  res.json({ message: "Simple Express Server is running!" });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
