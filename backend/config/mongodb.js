import dns from "dns";
import mongoose from "mongoose";

// Payment totals are changed with aggregation-pipeline updates, which Mongoose
// only allows when asked to.
mongoose.set("updatePipeline", true);

const connectDB = async () => {
  mongoose.connection.on("connected", () => console.log("Database Connected"));

  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is not defined in environment variables");
    }

    // Ensure SRV lookups succeed on networks whose default DNS blocks SRV queries
    if (process.env.MONGODB_URI.startsWith("mongodb+srv://")) {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
    }

    await mongoose.connect(process.env.MONGODB_URI);
  } catch (error) {
    console.error("Database Connection Error:", error.message);
    throw error;
  }
};

export default connectDB;
