import {
	setupDatabase as setupClientDatabase,
	getDb as getClientDb,
	getRawDb as getClientRawDb,
} from "./client.js";

export async function setupDatabase() {
	return setupClientDatabase();
}

export function getDb() {
	return getClientDb();
}

export function getRawDb() {
	return getClientRawDb();
}

export default setupDatabase;
