# The Firebase emulators: login and Firestore, with no account needed.
FROM node:26.15.0-alpine
RUN apk add --no-cache openjdk25-jre-headless \
  && npm install -g firebase-tools@16.0.1 \
  && firebase setup:emulators:firestore \
  && npm cache clean --force
WORKDIR /app
COPY firebase.json firestore.rules ./
# A folder inside the volume, because saving replaces the whole folder.
CMD ["firebase", "emulators:start", "--project", "demo-inference", "--import", "/data/saved", "--export-on-exit", "/data/saved"]
